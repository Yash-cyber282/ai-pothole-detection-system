"""Pydantic v2 request and response schemas."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float
    width: float
    height: float
    area_ratio: float = Field(..., description="Bounding box area / image area (0..1)")


class SingleDetection(BaseModel):
    detection_id: int
    class_id: int
    class_name: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox: BoundingBox
    severity: str = Field("low", description="low | medium | high")
    severity_score: float = Field(..., ge=0.0, le=1.0)
    severity_method: str = Field(
        "geometric_2d_heuristic",
        description="Method used to estimate severity",
    )
    estimated_distance_m: Optional[float] = None
    estimated_depth_cm: Optional[float] = None
    estimated_width_cm: Optional[float] = None


class VideoTimelinePoint(BaseModel):
    frame_index: int
    timestamp_s: float
    detections_count: int
    max_confidence: float
    severity: str


class VideoKeyframe(BaseModel):
    frame_index: int
    timestamp_s: float
    detections_count: int
    max_confidence: float
    image_url: str


class StereoSummary(BaseModel):
    baseline_cm: float
    focal_length_mm: float
    focal_length_px: float
    camera_height_m: float
    min_distance_m: Optional[float] = None
    max_distance_m: Optional[float] = None
    median_distance_m: Optional[float] = None
    valid_disparity_ratio: float
    hole_fill_method: str
    disparity_map_url: Optional[str] = None
    depth_map_url: Optional[str] = None
    warning: Optional[str] = None


class DetectionResponse(BaseModel):
    id: str
    created_at: str
    source_type: str
    status: str
    road_condition: str
    original_filename: str
    original_media_url: str
    annotated_media_url: Optional[str] = None
    depth_map_url: Optional[str] = None
    disparity_map_url: Optional[str] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    file_size_bytes: Optional[int] = None
    num_detections: int
    avg_confidence: Optional[float] = None
    max_confidence: Optional[float] = None
    confidence_threshold: float
    iou_threshold: float
    severity: str
    severity_method: str
    estimated_distance_m: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_source: Optional[str] = None
    location_label: Optional[str] = None
    processing_time_ms: Optional[float] = None
    detections: List[SingleDetection] = Field(default_factory=list)
    stereo_summary: Optional[StereoSummary] = None
    video_fps: Optional[float] = None
    video_duration_s: Optional[float] = None
    video_total_frames: Optional[int] = None
    video_processed_frames: Optional[int] = None
    video_frames_with_potholes: Optional[int] = None
    video_timeline: List[VideoTimelinePoint] = Field(default_factory=list)
    keyframes: List[VideoKeyframe] = Field(default_factory=list)
    notes: Optional[str] = None


class FrameDetectionResponse(BaseModel):
    status: str
    road_condition: str
    num_detections: int
    avg_confidence: Optional[float] = None
    max_confidence: Optional[float] = None
    severity: str
    severity_method: str
    processing_time_ms: float
    frame_width: int
    frame_height: int
    detections: List[SingleDetection] = Field(default_factory=list)
    saved_record_id: Optional[str] = None


class DetectionListItem(BaseModel):
    id: str
    created_at: str
    source_type: str
    status: str
    road_condition: str
    original_filename: str
    original_media_url: str
    annotated_media_url: Optional[str] = None
    depth_map_url: Optional[str] = None
    num_detections: int
    avg_confidence: Optional[float] = None
    max_confidence: Optional[float] = None
    confidence_threshold: float
    severity: str
    severity_method: str
    estimated_distance_m: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_source: Optional[str] = None
    location_label: Optional[str] = None
    processing_time_ms: Optional[float] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None


class DetectionListResponse(BaseModel):
    items: List[DetectionListItem]
    total: int
    limit: int
    offset: int


class LocationUpdateRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    location_label: Optional[str] = Field(None, max_length=255)


class SettingsPayload(BaseModel):
    default_confidence_threshold: float = Field(0.40, ge=0.05, le=0.95)
    default_iou_threshold: float = Field(0.45, ge=0.10, le=0.95)
    default_video_stride: int = Field(2, ge=1, le=30)
    stereo_baseline_cm: float = Field(23.5, gt=1.0, le=200.0)
    stereo_focal_length_mm: float = Field(8.0, gt=1.0, le=100.0)
    stereo_sensor_width_mm: float = Field(5.37, gt=1.0, le=50.0)
    stereo_camera_height_m: float = Field(1.4, gt=0.2, le=5.0)
    auto_save_live_detections: bool = False


class ModelInfoResponse(BaseModel):
    available: bool
    model_filename: str
    model_size_mb: Optional[float] = None
    architecture: Optional[str] = None
    base_model: Optional[str] = None
    task: Optional[str] = None
    ultralytics_version: Optional[str] = None
    parameter_count: Optional[int] = None
    input_size: Optional[int] = None
    num_classes: Optional[int] = None
    class_names: Dict[str, str] = Field(default_factory=dict)
    training_date: Optional[str] = None
    training_args: Dict[str, Any] = Field(default_factory=dict)
    training_metrics: Dict[str, float] = Field(default_factory=dict)
    load_error: Optional[str] = None
    device: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    version: str
    model_loaded: bool
    model_filename: str
    model_error: Optional[str] = None
    database_ok: bool
    database_dialect: str
    ffmpeg_available: bool
    stereo_wls_contrib: bool
    device: str


class AnalyticsResponse(BaseModel):
    summary: Dict[str, Any]
    severity_breakdown: List[Dict[str, Any]]
    source_breakdown: List[Dict[str, Any]]
    confidence_histogram: List[Dict[str, Any]]
    timeline_daily: List[Dict[str, Any]]
    latency_by_source: List[Dict[str, Any]]
    model_training_curve: List[Dict[str, Any]]
    model_final_metrics: Dict[str, Any]
    base_paper_benchmarks: Dict[str, Any]
