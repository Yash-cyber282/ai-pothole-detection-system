"""Transparent pothole severity estimation and road-condition assessment.

Aligns with the Group 6 report distinction:
- For single (monocular) images/video/live frames: uses a deterministic 2D geometric
  area-ratio & confidence heuristic (`geometric_2d_heuristic`). Does NOT claim physical depth.
- For calibrated binocular stereo pairs: combines 2D bounding-box geometry with
  StereoSGBM-estimated distance/width/relative depth (`stereo_depth_assisted`).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple


def classify_single_detection_severity(
    area_ratio: float,
    confidence: float,
    estimated_depth_cm: Optional[float] = None,
    estimated_width_cm: Optional[float] = None,
) -> Tuple[str, float, str]:
    """Return (severity_label, score_0_to_1, method_name) for a single pothole box."""
    # If binocular depth/width estimates are available, use depth-assisted scoring
    if estimated_depth_cm is not None and estimated_depth_cm >= 0:
        depth_norm = min(1.0, estimated_depth_cm / 12.0)  # >= 12cm normalized high
        width_norm = min(1.0, (estimated_width_cm or 0.0) / 80.0)
        area_norm = min(1.0, area_ratio / 0.15)
        score = 0.50 * depth_norm + 0.30 * width_norm + 0.20 * area_norm
        method = "stereo_depth_assisted"
    else:
        # Monocular 2D geometric area heuristic (no physical depth claimed)
        area_norm = min(1.0, area_ratio / 0.12)
        conf_factor = min(1.0, max(0.0, confidence))
        score = 0.80 * area_norm + 0.20 * conf_factor
        method = "geometric_2d_heuristic"

    score = round(min(1.0, max(0.0, score)), 4)

    if score >= 0.65:
        label = "high"
    elif score >= 0.33:
        label = "medium"
    else:
        label = "low"

    return label, score, method


def summarize_road_condition(detections: List[Dict[str, Any]]) -> Tuple[str, str, str]:
    """Return (overall_severity, road_condition, severity_method) across detections."""
    if not detections:
        return "none", "Non-Distressed", "geometric_2d_heuristic"

    sev_rank = {"none": 0, "low": 1, "medium": 2, "high": 3}
    top_det = max(detections, key=lambda d: (sev_rank.get(d.get("severity", "low"), 1), d.get("severity_score", 0.0)))
    top_sev = top_det.get("severity", "low")
    method = top_det.get("severity_method", "geometric_2d_heuristic")
    total_area = sum(d["bbox"]["area_ratio"] for d in detections)

    if len(detections) >= 5 or total_area >= 0.25 or top_sev == "high":
        road_condition = "Completely Broken / Severe"
    else:
        road_condition = "Pothole-Affected"

    return top_sev, road_condition, method
