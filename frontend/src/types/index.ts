export type SourceType = 'image' | 'stereo' | 'video' | 'live';
export type SeverityLevel = 'none' | 'low' | 'medium' | 'high' | 'error';

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
  area_ratio: number;
}

export interface SingleDetection {
  detection_id: number;
  class_id: number;
  class_name: string;
  confidence: number;
  bbox: BoundingBox;
  severity: string;
  severity_score: number;
  severity_method: string;
  estimated_distance_m?: number | null;
  estimated_depth_cm?: number | null;
  estimated_width_cm?: number | null;
}

export interface VideoTimelinePoint {
  frame_index: number;
  timestamp_s: number;
  detections_count: number;
  max_confidence: number;
  severity: string;
}

export interface VideoKeyframe {
  frame_index: number;
  timestamp_s: number;
  detections_count: number;
  max_confidence: number;
  image_url: string;
}

export interface StereoSummary {
  baseline_cm: number;
  focal_length_mm: number;
  focal_length_px: number;
  camera_height_m: number;
  min_distance_m?: number | null;
  max_distance_m?: number | null;
  median_distance_m?: number | null;
  valid_disparity_ratio: number;
  hole_fill_method: string;
  disparity_map_url?: string | null;
  depth_map_url?: string | null;
  warning?: string | null;
}

export interface DetectionRecord {
  id: string;
  created_at: string;
  source_type: SourceType;
  status: string;
  road_condition: string;
  original_filename: string;
  original_media_url: string;
  annotated_media_url?: string | null;
  depth_map_url?: string | null;
  disparity_map_url?: string | null;
  image_width?: number | null;
  image_height?: number | null;
  file_size_bytes?: number | null;
  num_detections: number;
  avg_confidence?: number | null;
  max_confidence?: number | null;
  confidence_threshold: number;
  iou_threshold?: number;
  severity: SeverityLevel;
  severity_method: string;
  estimated_distance_m?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  location_source?: string | null;
  location_label?: string | null;
  processing_time_ms?: number | null;
  detections?: SingleDetection[];
  stereo_summary?: StereoSummary | null;
  video_fps?: number | null;
  video_duration_s?: number | null;
  video_total_frames?: number | null;
  video_processed_frames?: number | null;
  video_frames_with_potholes?: number | null;
  video_timeline?: VideoTimelinePoint[];
  keyframes?: VideoKeyframe[];
  notes?: string | null;
}

export interface DetectionListResponse {
  items: DetectionRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface FrameDetectionResponse {
  status: string;
  road_condition: string;
  num_detections: number;
  avg_confidence?: number | null;
  max_confidence?: number | null;
  severity: SeverityLevel;
  severity_method: string;
  processing_time_ms: number;
  frame_width: number;
  frame_height: number;
  detections: SingleDetection[];
  saved_record_id?: string | null;
}

export interface HealthResponse {
  status: string;
  version: string;
  model_loaded: boolean;
  model_filename: string;
  model_error?: string | null;
  database_ok: boolean;
  database_dialect: string;
  ffmpeg_available: boolean;
  stereo_wls_contrib: boolean;
  device: string;
}

export interface ModelInfoResponse {
  available: boolean;
  model_filename: string;
  model_size_mb?: number | null;
  architecture?: string | null;
  base_model?: string | null;
  task?: string | null;
  ultralytics_version?: string | null;
  parameter_count?: number | null;
  input_size?: number | null;
  num_classes?: number | null;
  class_names: Record<string, string>;
  training_date?: string | null;
  training_args: Record<string, unknown>;
  training_metrics: Record<string, number>;
  load_error?: string | null;
  device?: string | null;
}

export interface SettingsPayload {
  default_confidence_threshold: number;
  default_iou_threshold: number;
  default_video_stride: number;
  stereo_baseline_cm: number;
  stereo_focal_length_mm: number;
  stereo_sensor_width_mm: number;
  stereo_camera_height_m: number;
  auto_save_live_detections: boolean;
}

export interface TrainingEpochPoint {
  epoch: number;
  train_box_loss: number | null;
  train_cls_loss: number | null;
  train_dfl_loss: number | null;
  val_box_loss: number | null;
  val_cls_loss: number | null;
  val_dfl_loss: number | null;
  precision: number | null;
  recall: number | null;
  mAP50: number | null;
  mAP50_95: number | null;
}

export interface AnalyticsResponse {
  summary: {
    total_scans: number;
    positive_scans: number;
    negative_scans: number;
    total_potholes_detected: number;
    geolocated_records: number;
    avg_confidence: number | null;
    avg_image_latency_ms: number | null;
    detection_rate_pct: number;
  };
  severity_breakdown: Array<{ name: string; key: string; count: number }>;
  source_breakdown: Array<{ source: string; count: number }>;
  confidence_histogram: Array<{ range: string; count: number }>;
  timeline_daily: Array<{ date: string; scans: number; potholes: number }>;
  latency_by_source: Array<{ source: string; avg_ms: number; count: number }>;
  model_training_curve: TrainingEpochPoint[];
  model_final_metrics: Record<string, number>;
  base_paper_benchmarks: {
    citation: string;
    group_info: {
      institution: string;
      department: string;
      group: string;
      members: Array<{ name: string; roll_no: string }>;
    };
    datasets: {
      condition_recognition_images: number;
      condition_classes: string[];
      detection_annotated_images: number;
      split_ratio: string;
    };
    condition_recognition_models: Array<{
      model: string;
      precision: number;
      recall: number;
      f1: number;
      accuracy: number;
    }>;
    detection_models: Array<{
      model: string;
      params_m: number;
      ap50: number;
      source: string;
    }>;
    stereo_ranging_error: Array<{
      distance_m: number;
      measured_avg_m: number;
      abs_error_m: number;
      relative_error_pct: number;
    }>;
    pipeline_latency_ms: {
      condition_recognition: number;
      pothole_detection: number;
      distance_measurement: number;
      total: number;
      hardware: string;
    };
    note: string;
  };
}

export interface LocationInput {
  latitude: string;
  longitude: string;
  source: 'browser' | 'manual';
  label: string;
}
