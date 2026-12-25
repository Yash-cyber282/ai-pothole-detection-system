import type {
  AnalyticsResponse,
  DetectionListResponse,
  DetectionRecord,
  FrameDetectionResponse,
  HealthResponse,
  LocationInput,
  ModelInfoResponse,
  SettingsPayload,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const API_PREFIX = `${API_BASE}/api`;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      message = data.detail || data.error || message;
    } catch {
      if (res.status === 405 && !API_BASE) {
        message =
          'Backend API is not connected on this deployed URL (HTTP 405). Set VITE_API_BASE_URL in Vercel to your FastAPI + best.pt server URL and redeploy, or run locally at http://localhost:8000/.';
      }
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

export function mediaUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE}${path}`;
}

export function reportDownloadUrl(id: string, format: 'json' | 'csv' | 'html'): string {
  return `${API_PREFIX}/detections/${id}/report?format=${format}`;
}

function appendLocation(fd: FormData, loc?: LocationInput | null) {
  if (!loc) return;
  const lat = Number.parseFloat(loc.latitude);
  const lon = Number.parseFloat(loc.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    fd.append('latitude', String(lat));
    fd.append('longitude', String(lon));
    fd.append('location_source', loc.source);
    if (loc.label.trim()) fd.append('location_label', loc.label.trim());
  }
}

export async function getHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_PREFIX}/health`);
  return parseResponse<HealthResponse>(res);
}

export async function getModelInfo(): Promise<ModelInfoResponse> {
  const res = await fetch(`${API_PREFIX}/model-info`);
  return parseResponse<ModelInfoResponse>(res);
}

export async function getSettings(): Promise<SettingsPayload> {
  const res = await fetch(`${API_PREFIX}/settings`);
  return parseResponse<SettingsPayload>(res);
}

export async function updateSettings(payload: SettingsPayload): Promise<SettingsPayload> {
  const res = await fetch(`${API_PREFIX}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<SettingsPayload>(res);
}

export async function detectImage(
  file: File,
  confidence: number,
  iou: number,
  location?: LocationInput | null,
): Promise<DetectionRecord> {
  const fd = new FormData();
  fd.append('image', file);
  fd.append('confidence', String(confidence));
  fd.append('iou', String(iou));
  appendLocation(fd, location);
  const res = await fetch(`${API_PREFIX}/detect/image`, { method: 'POST', body: fd });
  return parseResponse<DetectionRecord>(res);
}

export async function detectStereo(params: {
  leftImage: File;
  rightImage: File;
  confidence: number;
  iou: number;
  baselineCm: number;
  focalLengthMm: number;
  sensorWidthMm: number;
  cameraHeightM: number;
  location?: LocationInput | null;
}): Promise<DetectionRecord> {
  const fd = new FormData();
  fd.append('left_image', params.leftImage);
  fd.append('right_image', params.rightImage);
  fd.append('confidence', String(params.confidence));
  fd.append('iou', String(params.iou));
  fd.append('baseline_cm', String(params.baselineCm));
  fd.append('focal_length_mm', String(params.focalLengthMm));
  fd.append('sensor_width_mm', String(params.sensorWidthMm));
  fd.append('camera_height_m', String(params.cameraHeightM));
  appendLocation(fd, params.location);
  const res = await fetch(`${API_PREFIX}/detect/stereo`, { method: 'POST', body: fd });
  return parseResponse<DetectionRecord>(res);
}

export async function detectVideo(params: {
  video: File;
  confidence: number;
  iou: number;
  frameStride: number;
  location?: LocationInput | null;
}): Promise<DetectionRecord> {
  const fd = new FormData();
  fd.append('video', params.video);
  fd.append('confidence', String(params.confidence));
  fd.append('iou', String(params.iou));
  fd.append('frame_stride', String(params.frameStride));
  appendLocation(fd, params.location);
  const res = await fetch(`${API_PREFIX}/detect/video`, { method: 'POST', body: fd });
  return parseResponse<DetectionRecord>(res);
}

export async function detectLiveFrame(
  blob: Blob,
  confidence: number,
  iou: number,
  save: boolean,
  location?: LocationInput | null,
): Promise<FrameDetectionResponse> {
  const fd = new FormData();
  fd.append('frame', blob, 'frame.jpg');
  fd.append('confidence', String(confidence));
  fd.append('iou', String(iou));
  fd.append('save', String(save));
  appendLocation(fd, location);
  const res = await fetch(`${API_PREFIX}/detect/frame`, { method: 'POST', body: fd });
  return parseResponse<FrameDetectionResponse>(res);
}

export async function listDetections(params?: {
  status?: string;
  source_type?: string;
  severity?: string;
  search?: string;
  has_gps?: boolean;
  sort?: 'newest' | 'oldest';
  limit?: number;
  offset?: number;
}): Promise<DetectionListResponse> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.source_type && params.source_type !== 'all') qs.set('source_type', params.source_type);
  if (params?.severity && params.severity !== 'all') qs.set('severity', params.severity);
  if (params?.search) qs.set('search', params.search);
  if (params?.has_gps) qs.set('has_gps', 'true');
  if (params?.sort) qs.set('sort', params.sort);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  const res = await fetch(`${API_PREFIX}/detections?${qs.toString()}`);
  return parseResponse<DetectionListResponse>(res);
}

export async function getDetection(id: string): Promise<DetectionRecord> {
  const res = await fetch(`${API_PREFIX}/detections/${id}`);
  return parseResponse<DetectionRecord>(res);
}

export async function updateDetectionLocation(
  id: string,
  latitude: number,
  longitude: number,
  locationLabel?: string,
): Promise<DetectionRecord> {
  const res = await fetch(`${API_PREFIX}/detections/${id}/location`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude, longitude, location_label: locationLabel || null }),
  });
  return parseResponse<DetectionRecord>(res);
}

export async function deleteDetection(id: string): Promise<void> {
  const res = await fetch(`${API_PREFIX}/detections/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    throw new ApiError(`Failed to delete detection (${res.status})`, res.status);
  }
}

export async function getAnalytics(): Promise<AnalyticsResponse> {
  const res = await fetch(`${API_PREFIX}/analytics`);
  return parseResponse<AnalyticsResponse>(res);
}
