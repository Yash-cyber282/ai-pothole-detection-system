"""Binocular stereo ranging and depth-map service.

Implements the stereo pipeline described in Guan et al. (2025), Section 3.4:
  - Grayscale conversion & CLAHE / histogram contrast normalization
  - Semi-Global Block Matching (OpenCV StereoSGBM)
  - WLS filtering (when opencv-contrib ximgproc is installed) or edge-preserving
    inpainting/bilateral hole-filling fallback (explicitly reported)
  - Pinhole triangulation: Z = (b * f_px) / disparity
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from app.services.severity_service import (
    classify_single_detection_severity,
    summarize_road_condition,
)

logger = logging.getLogger(__name__)


class StereoService:
    """Computes disparity maps, depth maps, and pothole distance estimates from stereo pairs."""

    def __init__(self) -> None:
        self.has_wls_contrib: bool = hasattr(cv2, "ximgproc") and hasattr(
            cv2.ximgproc, "createDisparityWLSFilter"
        )

    def estimate_depth_and_enrich_detections(
        self,
        left_bgr: np.ndarray,
        right_bgr: np.ndarray,
        detections: List[Dict[str, Any]],
        baseline_cm: float = 23.5,
        focal_length_mm: float = 8.0,
        sensor_width_mm: float = 5.37,
        camera_height_m: float = 1.4,
    ) -> Tuple[np.ndarray, np.ndarray, List[Dict[str, Any]], Dict[str, Any]]:
        """Process a left/right binocular pair and enrich detections with distance estimates."""
        h, w = left_bgr.shape[:2]
        if right_bgr.shape[:2] != (h, w):
            right_bgr = cv2.resize(right_bgr, (w, h), interpolation=cv2.INTER_AREA)

        # Convert to grayscale and equalize contrast (base paper Sec. 4.3.1)
        left_gray = cv2.cvtColor(left_bgr, cv2.COLOR_BGR2GRAY)
        right_gray = cv2.cvtColor(right_bgr, cv2.COLOR_BGR2GRAY)
        left_eq = cv2.equalizeHist(left_gray)
        right_eq = cv2.equalizeHist(right_gray)

        # StereoSGBM parameters tuned for road imagery
        num_disp = max(64, (w // 10 // 16) * 16)
        num_disp = min(num_disp, 160)
        block_size = 5
        left_matcher = cv2.StereoSGBM_create(
            minDisparity=0,
            numDisparities=num_disp,
            blockSize=block_size,
            P1=8 * 3 * block_size ** 2,
            P2=32 * 3 * block_size ** 2,
            disp12MaxDiff=1,
            uniquenessRatio=10,
            speckleWindowSize=100,
            speckleRange=32,
            preFilterCap=63,
            mode=cv2.STEREO_SGBM_MODE_SGBM_3WAY,
        )

        disp_raw = left_matcher.compute(left_eq, right_eq).astype(np.float32) / 16.0
        hole_fill_method = "cv2.ximgproc WLS Filter"

        if self.has_wls_contrib:
            right_matcher = cv2.ximgproc.createRightMatcher(left_matcher)
            disp_right = right_matcher.compute(right_eq, left_eq)
            wls_filter = cv2.ximgproc.createDisparityWLSFilter(matcher_left=left_matcher)
            wls_filter.setLambda(8000.0)
            wls_filter.setSigmaColor(1.5)
            disp_filtered = wls_filter.filter(
                (disp_raw * 16.0).astype(np.int16), left_eq, None, disp_right
            ).astype(np.float32) / 16.0
        else:
            hole_fill_method = "Telea Inpainting + Bilateral Filter (fallback; install opencv-contrib-python for WLS)"
            valid_mask = (disp_raw > 0.5).astype(np.uint8)
            hole_mask = ((disp_raw <= 0.5)).astype(np.uint8) * 255
            if np.any(valid_mask):
                disp_norm_u8 = cv2.normalize(
                    np.clip(disp_raw, 0, num_disp), None, 0, 255, cv2.NORM_MINMAX
                ).astype(np.uint8)
                inpainted_u8 = cv2.inpaint(disp_norm_u8, hole_mask, 3, cv2.INPAINT_TELEA)
                smoothed_u8 = cv2.bilateralFilter(inpainted_u8, d=7, sigmaColor=25, sigmaSpace=25)
                disp_filtered = (smoothed_u8.astype(np.float32) / 255.0) * float(num_disp)
                # Preserve exact raw values where valid
                disp_filtered[disp_raw > 0.5] = disp_raw[disp_raw > 0.5]
            else:
                disp_filtered = np.zeros_like(disp_raw)

        # Compute focal length in pixels from sensor width & lens focal length
        focal_length_px = (focal_length_mm * float(w)) / max(0.1, sensor_width_mm)
        baseline_m = baseline_cm / 100.0

        valid_disp = disp_filtered > 0.5
        valid_ratio = float(np.mean(valid_disp))

        # Z = (b * f_px) / disparity
        depth_m = np.full((h, w), np.nan, dtype=np.float32)
        depth_m[valid_disp] = (baseline_m * focal_length_px) / disp_filtered[valid_disp]
        # Clamp reasonable outdoor road range (0.5m to 60m)
        depth_m = np.where((depth_m >= 0.5) & (depth_m <= 60.0), depth_m, np.nan)

        # Visualizations
        disp_vis_u8 = np.clip((disp_filtered / float(max(1, num_disp))) * 255.0, 0, 255).astype(np.uint8)
        disparity_vis_bgr = cv2.cvtColor(disp_vis_u8, cv2.COLOR_GRAY2BGR)

        depth_for_vis = np.nan_to_num(depth_m, nan=40.0, posinf=40.0, neginf=0.5)
        depth_vis_u8 = np.clip((1.0 - (depth_for_vis / 40.0)) * 255.0, 0, 255).astype(np.uint8)
        depth_vis_bgr = cv2.applyColorMap(depth_vis_u8, cv2.COLORMAP_TURBO)

        # Enrich each YOLO detection with binocular distance, estimated width, and relative depth
        enriched: List[Dict[str, Any]] = []
        det_distances: List[float] = []

        for det in detections:
            d_copy = dict(det)
            bbox = d_copy["bbox"]
            x1 = max(0, min(w - 1, int(bbox["x1"])))
            y1 = max(0, min(h - 1, int(bbox["y1"])))
            x2 = max(x1 + 1, min(w, int(bbox["x2"])))
            y2 = max(y1 + 1, min(h, int(bbox["y2"])))

            roi_depth = depth_m[y1:y2, x1:x2]
            roi_valid = roi_depth[~np.isnan(roi_depth)]

            est_dist_m: Optional[float] = None
            est_width_cm: Optional[float] = None
            est_depth_cm: Optional[float] = None

            if roi_valid.size >= 10:
                est_dist_m = float(np.median(roi_valid))
                det_distances.append(est_dist_m)
                est_width_cm = (bbox["width"] * est_dist_m / max(1.0, focal_length_px)) * 100.0

                # Estimate depression relative to surrounding pavement rim
                pad_x = max(8, int(bbox["width"] * 0.25))
                pad_y = max(8, int(bbox["height"] * 0.25))
                ox1, oy1 = max(0, x1 - pad_x), max(0, y1 - pad_y)
                ox2, oy2 = min(w, x2 + pad_x), min(h, y2 + pad_y)
                ring_mask = np.ones((oy2 - oy1, ox2 - ox1), dtype=bool)
                ring_mask[y1 - oy1 : y2 - oy1, x1 - ox1 : x2 - ox1] = False
                ring_vals = depth_m[oy1:oy2, ox1:ox2][ring_mask]
                ring_valid = ring_vals[~np.isnan(ring_vals)]
                if ring_valid.size >= 10:
                    delta_m = float(np.percentile(roi_valid, 80) - np.median(ring_valid))
                    if delta_m > 0:
                        est_depth_cm = min(40.0, delta_m * 100.0)
                    else:
                        est_depth_cm = 0.0

            sev, sev_score, sev_method = classify_single_detection_severity(
                area_ratio=bbox["area_ratio"],
                confidence=d_copy["confidence"],
                estimated_depth_cm=est_depth_cm,
                estimated_width_cm=est_width_cm,
            )

            d_copy["estimated_distance_m"] = round(est_dist_m, 2) if est_dist_m is not None else None
            d_copy["estimated_width_cm"] = round(est_width_cm, 1) if est_width_cm is not None else None
            d_copy["estimated_depth_cm"] = round(est_depth_cm, 1) if est_depth_cm is not None else None
            d_copy["severity"] = sev
            d_copy["severity_score"] = sev_score
            d_copy["severity_method"] = sev_method
            enriched.append(d_copy)

        all_valid = depth_m[~np.isnan(depth_m)]
        overall_sev, road_cond, sev_method = summarize_road_condition(enriched)

        warning = None
        if valid_ratio < 0.15:
            warning = (
                "Low stereo disparity coverage (<15%). Ensure images are a synchronized, "
                "rectified left/right binocular pair rather than identical or unrelated views."
            )

        summary = {
            "baseline_cm": round(baseline_cm, 2),
            "focal_length_mm": round(focal_length_mm, 2),
            "focal_length_px": round(focal_length_px, 1),
            "camera_height_m": round(camera_height_m, 2),
            "min_distance_m": round(float(np.min(all_valid)), 2) if all_valid.size else None,
            "max_distance_m": round(float(np.max(all_valid)), 2) if all_valid.size else None,
            "median_distance_m": round(float(np.median(det_distances)), 2)
            if det_distances
            else (round(float(np.median(all_valid)), 2) if all_valid.size else None),
            "valid_disparity_ratio": round(valid_ratio, 4),
            "hole_fill_method": hole_fill_method,
            "warning": warning,
            "overall_severity": overall_sev,
            "road_condition": road_cond,
            "severity_method": sev_method,
        }

        return disparity_vis_bgr, depth_vis_bgr, enriched, summary


stereo_service = StereoService()
