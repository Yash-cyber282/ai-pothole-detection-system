"""Video processing service using OpenCV, YOLO best.pt, and ffmpeg H.264 transcoding."""

from __future__ import annotations

import logging
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any, Dict, List

import cv2

from app.core.config import MAX_VIDEO_PROCESSED_FRAMES, RESULTS_DIR
from app.services.severity_service import summarize_road_condition
from app.services.yolo_service import yolo_service
from app.utils.image_utils import draw_detections_on_image

logger = logging.getLogger(__name__)


def is_ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


class VideoService:
    """Processes uploaded videos frame-by-frame and outputs browser-compatible annotated video."""

    def process_video(
        self,
        record_id: str,
        input_path: Path,
        conf_threshold: float = 0.40,
        iou_threshold: float = 0.45,
        frame_stride: int = 2,
    ) -> Dict[str, Any]:
        cap = cv2.VideoCapture(str(input_path))
        if not cap.isOpened():
            return {"success": False, "error": "Unable to open or decode the uploaded video file."}

        try:
            fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
            if fps <= 0.1 or fps > 240.0:
                fps = 25.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

            if width <= 0 or height <= 0:
                return {"success": False, "error": "Video contains invalid frame dimensions."}

            out_fps = max(1.0, fps / float(max(1, frame_stride)))
            raw_output_path = RESULTS_DIR / f"{record_id}_raw.mp4"
            final_output_path = RESULTS_DIR / f"{record_id}_annotated.mp4"

            writer = cv2.VideoWriter(
                str(raw_output_path),
                cv2.VideoWriter_fourcc(*"mp4v"),
                out_fps,
                (width, height),
            )
            if not writer.isOpened():
                return {"success": False, "error": "Failed to initialize video encoder."}

            start_total = time.perf_counter()
            frame_idx = 0
            processed_frames = 0
            frames_with_potholes = 0
            total_box_count = 0
            all_confidences: List[float] = []
            peak_detections: List[Dict[str, Any]] = []
            peak_count = 0
            timeline: List[Dict[str, Any]] = []
            keyframes: List[Dict[str, Any]] = []
            max_keyframes = 6

            while processed_frames < MAX_VIDEO_PROCESSED_FRAMES:
                ret, frame = cap.read()
                if not ret:
                    break

                if frame_idx % frame_stride == 0:
                    res = yolo_service.predict_bgr(
                        frame,
                        conf_threshold=conf_threshold,
                        iou_threshold=iou_threshold,
                    )
                    if not res["success"]:
                        writer.release()
                        raw_output_path.unlink(missing_ok=True)
                        return {"success": False, "error": res["error"]}

                    dets = res["detections"]
                    ts = round(frame_idx / fps, 2)
                    banner = f"ROADGUARD | t={ts:.1f}s | detections={len(dets)} | {res['road_condition']}"
                    annotated = draw_detections_on_image(frame, dets, banner_text=banner)
                    writer.write(annotated)

                    processed_frames += 1
                    total_box_count += len(dets)
                    max_c = float(res["max_confidence"] or 0.0)
                    if dets:
                        frames_with_potholes += 1
                        all_confidences.extend(d["confidence"] for d in dets)
                        if len(dets) > peak_count:
                            peak_count = len(dets)
                            peak_detections = dets

                        # Save evenly spaced high-signal keyframe snapshots
                        if len(keyframes) < max_keyframes:
                            if not keyframes or (ts - keyframes[-1]["timestamp_s"] >= 1.5) or max_c > keyframes[-1]["max_confidence"] + 0.12:
                                kf_name = f"{record_id}_kf_{frame_idx}.jpg"
                                kf_path = RESULTS_DIR / kf_name
                                cv2.imwrite(str(kf_path), annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
                                keyframes.append({
                                    "frame_index": frame_idx,
                                    "timestamp_s": ts,
                                    "detections_count": len(dets),
                                    "max_confidence": round(max_c, 4),
                                    "image_url": f"/api/media/results/{kf_name}",
                                })

                    timeline.append({
                        "frame_index": frame_idx,
                        "timestamp_s": ts,
                        "detections_count": len(dets),
                        "max_confidence": round(max_c, 4),
                        "severity": res["severity"],
                    })

                frame_idx += 1

            writer.release()
            total_elapsed_ms = (time.perf_counter() - start_total) * 1000.0

            if processed_frames == 0:
                raw_output_path.unlink(missing_ok=True)
                return {"success": False, "error": "No readable frames were found in the video."}

            # Transcode to H.264 (yuv420p) for universal browser playback when ffmpeg is available
            output_path = raw_output_path
            if is_ffmpeg_available():
                try:
                    cmd = [
                        "ffmpeg", "-y", "-i", str(raw_output_path),
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                        str(final_output_path),
                    ]
                    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
                    if proc.returncode == 0 and final_output_path.exists():
                        raw_output_path.unlink(missing_ok=True)
                        output_path = final_output_path
                    else:
                        logger.warning("ffmpeg transcode failed, falling back to raw mp4v: %s", proc.stderr[-300:])
                        raw_output_path.rename(final_output_path)
                        output_path = final_output_path
                except Exception as exc:
                    logger.warning("ffmpeg transcode exception: %s", exc)
                    raw_output_path.rename(final_output_path)
                    output_path = final_output_path
            else:
                raw_output_path.rename(final_output_path)
                output_path = final_output_path

            duration_s = round(frame_idx / fps, 2) if fps > 0 else 0.0
            overall_sev, road_cond, sev_method = summarize_road_condition(peak_detections)
            avg_conf = round(sum(all_confidences) / len(all_confidences), 4) if all_confidences else None
            max_conf = round(max(all_confidences), 4) if all_confidences else None

            return {
                "success": True,
                "annotated_video_path": str(output_path),
                "annotated_video_name": output_path.name,
                "image_width": width,
                "image_height": height,
                "video_fps": round(fps, 2),
                "video_duration_s": duration_s,
                "video_total_frames": total_frames or frame_idx,
                "video_processed_frames": processed_frames,
                "video_frames_with_potholes": frames_with_potholes,
                "num_detections": total_box_count,
                "avg_confidence": avg_conf,
                "max_confidence": max_conf,
                "severity": overall_sev,
                "road_condition": road_cond,
                "severity_method": sev_method,
                "detections": peak_detections,
                "video_timeline": timeline,
                "keyframes": keyframes,
                "processing_time_ms": round(total_elapsed_ms, 2),
            }
        finally:
            cap.release()


video_service = VideoService()
