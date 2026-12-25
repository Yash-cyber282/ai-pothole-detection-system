"""SQLAlchemy CRUD service for persisted detections and application settings."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import desc, asc, or_
from sqlalchemy.orm import Session

from app.core.config import (
    DEFAULT_CONFIDENCE_THRESHOLD,
    DEFAULT_IOU_THRESHOLD,
    DEFAULT_VIDEO_STRIDE,
    RESULTS_DIR,
    STEREO_BASELINE_CM,
    STEREO_CAMERA_HEIGHT_M,
    STEREO_FOCAL_LENGTH_MM,
    STEREO_SENSOR_WIDTH_MM,
)
from app.models.detection import AppSetting, DetectionRecord

logger = logging.getLogger(__name__)


def _to_media_url(raw_path: Optional[str]) -> Optional[str]:
    if not raw_path:
        return None
    p = Path(raw_path)
    bucket = "results" if "results" in p.parts else "uploads"
    return f"/api/media/{bucket}/{p.name}"


def serialize_record_item(record: DetectionRecord) -> Dict[str, Any]:
    return {
        "id": record.id,
        "created_at": record.created_at.isoformat(),
        "source_type": record.source_type,
        "status": record.status,
        "road_condition": record.road_condition,
        "original_filename": record.original_filename,
        "original_media_url": _to_media_url(record.original_media_path) or "",
        "annotated_media_url": _to_media_url(record.annotated_media_path),
        "depth_map_url": _to_media_url(record.depth_map_path),
        "num_detections": record.num_detections,
        "avg_confidence": record.avg_confidence,
        "max_confidence": record.max_confidence,
        "confidence_threshold": record.confidence_threshold,
        "severity": record.severity,
        "severity_method": record.severity_method,
        "estimated_distance_m": record.estimated_distance_m,
        "latitude": record.latitude,
        "longitude": record.longitude,
        "location_source": record.location_source,
        "location_label": record.location_label,
        "processing_time_ms": record.processing_time_ms,
        "image_width": record.image_width,
        "image_height": record.image_height,
    }


def serialize_record_detail(record: DetectionRecord) -> Dict[str, Any]:
    item = serialize_record_item(record)
    item.update({
        "disparity_map_url": _to_media_url(record.disparity_map_path),
        "file_size_bytes": record.file_size_bytes,
        "iou_threshold": record.iou_threshold,
        "detections": json.loads(record.detections_json or "[]"),
        "video_fps": record.video_fps,
        "video_duration_s": record.video_duration_s,
        "video_total_frames": record.video_total_frames,
        "video_processed_frames": record.video_processed_frames,
        "video_frames_with_potholes": record.video_frames_with_potholes,
        "video_timeline": json.loads(record.video_timeline_json or "[]"),
        "keyframes": json.loads(record.keyframes_json or "[]"),
        "notes": record.notes,
    })
    return item


class HistoryService:
    """Encapsulates all DB queries for detections and settings."""

    def create(self, db: Session, record: DetectionRecord) -> DetectionRecord:
        db.add(record)
        db.commit()
        db.refresh(record)
        return record

    def list_records(
        self,
        db: Session,
        status: Optional[str] = None,
        source_type: Optional[str] = None,
        severity: Optional[str] = None,
        search: Optional[str] = None,
        has_gps: Optional[bool] = None,
        sort: str = "newest",
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[DetectionRecord], int]:
        query = db.query(DetectionRecord)

        if status and status != "all":
            query = query.filter(DetectionRecord.status == status)
        if source_type and source_type != "all":
            query = query.filter(DetectionRecord.source_type == source_type)
        if severity and severity != "all":
            query = query.filter(DetectionRecord.severity == severity)
        if has_gps is True:
            query = query.filter(
                DetectionRecord.latitude.is_not(None),
                DetectionRecord.longitude.is_not(None),
            )
        if search:
            pattern = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    DetectionRecord.original_filename.ilike(pattern),
                    DetectionRecord.location_label.ilike(pattern),
                    DetectionRecord.road_condition.ilike(pattern),
                    DetectionRecord.id.ilike(pattern),
                )
            )

        total = query.count()
        order_col = desc(DetectionRecord.created_at) if sort == "newest" else asc(DetectionRecord.created_at)
        items = query.order_by(order_col).offset(offset).limit(limit).all()
        return items, total

    def get_by_id(self, db: Session, record_id: str) -> Optional[DetectionRecord]:
        return db.query(DetectionRecord).filter(DetectionRecord.id == record_id).first()

    def update_location(
        self,
        db: Session,
        record_id: str,
        latitude: float,
        longitude: float,
        location_label: Optional[str] = None,
    ) -> Optional[DetectionRecord]:
        record = self.get_by_id(db, record_id)
        if record is None:
            return None
        record.latitude = round(latitude, 6)
        record.longitude = round(longitude, 6)
        record.location_source = "manual"
        record.location_label = location_label
        db.commit()
        db.refresh(record)
        return record

    def delete(self, db: Session, record_id: str) -> bool:
        record = self.get_by_id(db, record_id)
        if record is None:
            return False

        # Clean up stored media files safely
        paths_to_remove = [
            record.original_media_path,
            record.annotated_media_path,
            record.depth_map_path,
            record.disparity_map_path,
        ]
        # Clean up video keyframes too
        try:
            kfs = json.loads(record.keyframes_json or "[]")
            for kf in kfs:
                url = kf.get("image_url", "")
                if url:
                    paths_to_remove.append(str(RESULTS_DIR / Path(url).name))
        except Exception:
            pass

        for raw in paths_to_remove:
            if raw:
                p = Path(raw)
                if p.exists() and p.is_file():
                    try:
                        p.unlink()
                    except OSError as exc:
                        logger.warning("Failed to remove media file %s: %s", p, exc)

        db.delete(record)
        db.commit()
        return True

    def get_settings(self, db: Session) -> Dict[str, Any]:
        defaults: Dict[str, Any] = {
            "default_confidence_threshold": DEFAULT_CONFIDENCE_THRESHOLD,
            "default_iou_threshold": DEFAULT_IOU_THRESHOLD,
            "default_video_stride": DEFAULT_VIDEO_STRIDE,
            "stereo_baseline_cm": STEREO_BASELINE_CM,
            "stereo_focal_length_mm": STEREO_FOCAL_LENGTH_MM,
            "stereo_sensor_width_mm": STEREO_SENSOR_WIDTH_MM,
            "stereo_camera_height_m": STEREO_CAMERA_HEIGHT_M,
            "auto_save_live_detections": False,
        }
        rows = db.query(AppSetting).all()
        for row in rows:
            if row.key in defaults:
                try:
                    defaults[row.key] = json.loads(row.value)
                except Exception:
                    defaults[row.key] = row.value
        return defaults

    def update_settings(self, db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
        for key, value in payload.items():
            encoded = json.dumps(value)
            existing = db.query(AppSetting).filter(AppSetting.key == key).first()
            if existing:
                existing.value = encoded
            else:
                db.add(AppSetting(key=key, value=encoded))
        db.commit()
        return self.get_settings(db)


history_service = HistoryService()
