"""SQLAlchemy ORM models for detection records and persistent settings."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DetectionRecord(Base):
    """Stores metadata and JSON details for every image, stereo, video, or live detection."""

    __tablename__ = "detections"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), default="image", nullable=False)  # image | stereo | video | live
    status: Mapped[str] = mapped_column(String(32), default="no_detection", nullable=False)  # pothole_detected | no_detection | error
    road_condition: Mapped[str] = mapped_column(String(64), default="Non-Distressed", nullable=False)

    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_media_path: Mapped[str] = mapped_column(String(512), nullable=False)
    annotated_media_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    depth_map_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    disparity_map_path: Mapped[str | None] = mapped_column(String(512), nullable=True)

    image_width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    file_size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    num_detections: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence_threshold: Mapped[float] = mapped_column(Float, default=0.40, nullable=False)
    iou_threshold: Mapped[float] = mapped_column(Float, default=0.45, nullable=False)

    severity: Mapped[str] = mapped_column(String(24), default="none", nullable=False)  # none | low | medium | high
    severity_method: Mapped[str] = mapped_column(String(64), default="geometric_2d_heuristic", nullable=False)
    estimated_distance_m: Mapped[float | None] = mapped_column(Float, nullable=True)

    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    location_source: Mapped[str | None] = mapped_column(String(32), nullable=True)  # exif | browser | manual | null
    location_label: Mapped[str | None] = mapped_column(String(255), nullable=True)

    processing_time_ms: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Video-specific summary fields
    video_fps: Mapped[float | None] = mapped_column(Float, nullable=True)
    video_duration_s: Mapped[float | None] = mapped_column(Float, nullable=True)
    video_total_frames: Mapped[int | None] = mapped_column(Integer, nullable=True)
    video_processed_frames: Mapped[int | None] = mapped_column(Integer, nullable=True)
    video_frames_with_potholes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    video_timeline_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    keyframes_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    detections_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        Index("ix_detections_created_at", "created_at"),
        Index("ix_detections_status", "status"),
        Index("ix_detections_severity", "severity"),
        Index("ix_detections_source_type", "source_type"),
    )


class AppSetting(Base):
    """Key-value store for user-adjustable system settings."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)
