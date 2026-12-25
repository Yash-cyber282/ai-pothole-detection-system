"""REST API endpoints for detection, binocular stereo, video, live frames, history, analytics, and reports."""

from __future__ import annotations

import csv
import html
import io
import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import cv2
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import (
    ALLOWED_IMAGE_EXTENSIONS,
    ALLOWED_VIDEO_EXTENSIONS,
    APP_VERSION,
    DEFAULT_CONFIDENCE_THRESHOLD,
    DEFAULT_IOU_THRESHOLD,
    DEFAULT_VIDEO_STRIDE,
    MAX_CONFIDENCE_THRESHOLD,
    MAX_IMAGE_SIZE_BYTES,
    MAX_IMAGE_SIZE_MB,
    MAX_VIDEO_SIZE_BYTES,
    MAX_VIDEO_SIZE_MB,
    MIN_CONFIDENCE_THRESHOLD,
    RESULTS_DIR,
    STEREO_BASELINE_CM,
    STEREO_CAMERA_HEIGHT_M,
    STEREO_FOCAL_LENGTH_MM,
    STEREO_SENSOR_WIDTH_MM,
    UPLOAD_DIR,
)
from app.database.session import engine, get_db
from app.models.detection import DetectionRecord
from app.schemas.detection import (
    AnalyticsResponse,
    DetectionListResponse,
    DetectionResponse,
    FrameDetectionResponse,
    HealthResponse,
    LocationUpdateRequest,
    ModelInfoResponse,
    SettingsPayload,
)
from app.services.analytics_service import compute_analytics
from app.services.history_service import (
    history_service,
    serialize_record_detail,
    serialize_record_item,
)
from app.services.stereo_service import stereo_service
from app.services.video_service import is_ffmpeg_available, video_service
from app.services.yolo_service import yolo_service
from app.utils.exif_gps import extract_exif_gps
from app.utils.image_utils import (
    decode_image_bgr,
    draw_detections_on_image,
    safe_media_path,
    validate_image_bytes,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def _clamp_conf(value: float) -> float:
    return max(MIN_CONFIDENCE_THRESHOLD, min(MAX_CONFIDENCE_THRESHOLD, float(value)))


def _clamp_iou(value: float) -> float:
    return max(0.10, min(0.95, float(value)))


def _resolve_location(
    image_bytes: Optional[bytes],
    latitude: Optional[float],
    longitude: Optional[float],
    location_source: Optional[str],
    location_label: Optional[str],
) -> tuple[Optional[float], Optional[float], Optional[str], Optional[str]]:
    if latitude is not None and longitude is not None:
        if -90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0:
            src = location_source if location_source in ("browser", "manual", "exif") else "manual"
            return round(latitude, 6), round(longitude, 6), src, location_label
    if image_bytes:
        exif_lat, exif_lon = extract_exif_gps(image_bytes)
        if exif_lat is not None and exif_lon is not None:
            return exif_lat, exif_lon, "exif", location_label
    return None, None, None, location_label


@router.get("/health", response_model=HealthResponse)
def health_check():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    return HealthResponse(
        status="healthy" if (yolo_service.is_loaded and db_ok) else "degraded",
        version=APP_VERSION,
        model_loaded=yolo_service.is_loaded,
        model_filename=yolo_service.model_path.name,
        model_error=yolo_service.load_error,
        database_ok=db_ok,
        database_dialect=engine.dialect.name,
        ffmpeg_available=is_ffmpeg_available(),
        stereo_wls_contrib=stereo_service.has_wls_contrib,
        device=yolo_service.device,
    )


@router.get("/model-info", response_model=ModelInfoResponse)
def model_info():
    return ModelInfoResponse(**yolo_service.get_model_info())


@router.post("/detect/image", response_model=DetectionResponse)
async def detect_image(
    image: UploadFile = File(...),
    confidence: float = Form(default=DEFAULT_CONFIDENCE_THRESHOLD),
    iou: float = Form(default=DEFAULT_IOU_THRESHOLD),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    location_source: Optional[str] = Form(default=None),
    location_label: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    if not yolo_service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=yolo_service.load_error or "Trained YOLO model (best.pt) is not loaded.",
        )

    if not image.filename:
        raise HTTPException(status_code=400, detail="Missing image filename.")

    ext = Path(image.filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_IMAGE_EXTENSIONS))}",
        )

    contents = await image.read()
    if len(contents) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Image exceeds maximum size limit of {MAX_IMAGE_SIZE_MB} MB.",
        )

    ok, err, _ = validate_image_bytes(contents)
    if not ok:
        raise HTTPException(status_code=400, detail=err)

    img_bgr = decode_image_bgr(contents)
    if img_bgr is None:
        raise HTTPException(status_code=400, detail="Could not decode image pixels.")

    conf = _clamp_conf(confidence)
    iou_val = _clamp_iou(iou)
    record_id = str(uuid.uuid4())
    safe_ext = ".jpg" if ext == ".jpeg" else ext

    upload_path = UPLOAD_DIR / f"{record_id}_original{safe_ext}"
    upload_path.write_bytes(contents)

    result = yolo_service.predict_bgr(img_bgr, conf_threshold=conf, iou_threshold=iou_val)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["error"])

    detections = result["detections"]
    num_dets = result["num_detections"]
    status = "pothole_detected" if num_dets > 0 else "no_detection"

    banner = f"YOLOv8n | {num_dets} pothole(s) | {result['road_condition']} | {result['processing_time_ms']:.0f}ms"
    annotated_bgr = draw_detections_on_image(img_bgr, detections, banner_text=banner)
    annotated_path = RESULTS_DIR / f"{record_id}_annotated.jpg"
    cv2.imwrite(str(annotated_path), annotated_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])

    lat, lon, loc_src, loc_lbl = _resolve_location(contents, latitude, longitude, location_source, location_label)

    record = DetectionRecord(
        id=record_id,
        created_at=datetime.now(timezone.utc),
        source_type="image",
        status=status,
        road_condition=result["road_condition"],
        original_filename=image.filename,
        original_media_path=str(upload_path),
        annotated_media_path=str(annotated_path),
        image_width=result["image_width"],
        image_height=result["image_height"],
        file_size_bytes=len(contents),
        num_detections=num_dets,
        avg_confidence=result["avg_confidence"],
        max_confidence=result["max_confidence"],
        confidence_threshold=conf,
        iou_threshold=iou_val,
        severity=result["severity"],
        severity_method=result["severity_method"],
        latitude=lat,
        longitude=lon,
        location_source=loc_src,
        location_label=loc_lbl,
        processing_time_ms=result["processing_time_ms"],
        detections_json=json.dumps(detections),
    )
    history_service.create(db, record)
    return DetectionResponse(**serialize_record_detail(record))


@router.post("/detect/stereo", response_model=DetectionResponse)
async def detect_stereo(
    left_image: UploadFile = File(...),
    right_image: UploadFile = File(...),
    confidence: float = Form(default=DEFAULT_CONFIDENCE_THRESHOLD),
    iou: float = Form(default=DEFAULT_IOU_THRESHOLD),
    baseline_cm: float = Form(default=STEREO_BASELINE_CM),
    focal_length_mm: float = Form(default=STEREO_FOCAL_LENGTH_MM),
    sensor_width_mm: float = Form(default=STEREO_SENSOR_WIDTH_MM),
    camera_height_m: float = Form(default=STEREO_CAMERA_HEIGHT_M),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    location_source: Optional[str] = Form(default=None),
    location_label: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    """Binocular stereo detection: YOLOv8n on left view + StereoSGBM disparity & depth ranging."""
    if not yolo_service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=yolo_service.load_error or "Trained YOLO model (best.pt) is not loaded.",
        )

    left_bytes = await left_image.read()
    right_bytes = await right_image.read()

    for label, raw in (("left", left_bytes), ("right", right_bytes)):
        if len(raw) > MAX_IMAGE_SIZE_BYTES:
            raise HTTPException(status_code=413, detail=f"{label.title()} image exceeds {MAX_IMAGE_SIZE_MB} MB limit.")
        ok, err, _ = validate_image_bytes(raw)
        if not ok:
            raise HTTPException(status_code=400, detail=f"Invalid {label} image: {err}")

    left_bgr = decode_image_bgr(left_bytes)
    right_bgr = decode_image_bgr(right_bytes)
    if left_bgr is None or right_bgr is None:
        raise HTTPException(status_code=400, detail="Could not decode stereo image pair.")

    conf = _clamp_conf(confidence)
    iou_val = _clamp_iou(iou)
    record_id = str(uuid.uuid4())
    ext = Path(left_image.filename or "left.jpg").suffix.lower()
    safe_ext = ext if ext in ALLOWED_IMAGE_EXTENSIONS else ".jpg"

    left_path = UPLOAD_DIR / f"{record_id}_left{safe_ext}"
    left_path.write_bytes(left_bytes)

    yolo_res = yolo_service.predict_bgr(left_bgr, conf_threshold=conf, iou_threshold=iou_val)
    if not yolo_res["success"]:
        raise HTTPException(status_code=500, detail=yolo_res["error"])

    disparity_bgr, depth_bgr, enriched_dets, stereo_meta = stereo_service.estimate_depth_and_enrich_detections(
        left_bgr=left_bgr,
        right_bgr=right_bgr,
        detections=yolo_res["detections"],
        baseline_cm=max(1.0, min(200.0, baseline_cm)),
        focal_length_mm=max(1.0, min(100.0, focal_length_mm)),
        sensor_width_mm=max(1.0, min(50.0, sensor_width_mm)),
        camera_height_m=max(0.2, min(5.0, camera_height_m)),
    )

    disp_path = RESULTS_DIR / f"{record_id}_disparity.jpg"
    depth_path = RESULTS_DIR / f"{record_id}_depth.jpg"
    annotated_path = RESULTS_DIR / f"{record_id}_annotated.jpg"

    cv2.imwrite(str(disp_path), disparity_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    cv2.imwrite(str(depth_path), depth_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

    banner = f"STEREO SGBM | {len(enriched_dets)} pothole(s) | b={stereo_meta['baseline_cm']}cm f={stereo_meta['focal_length_mm']}mm"
    annotated_bgr = draw_detections_on_image(left_bgr, enriched_dets, banner_text=banner)
    cv2.imwrite(str(annotated_path), annotated_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])

    lat, lon, loc_src, loc_lbl = _resolve_location(left_bytes, latitude, longitude, location_source, location_label)
    num_dets = len(enriched_dets)
    status = "pothole_detected" if num_dets > 0 else "no_detection"

    record = DetectionRecord(
        id=record_id,
        created_at=datetime.now(timezone.utc),
        source_type="stereo",
        status=status,
        road_condition=stereo_meta["road_condition"],
        original_filename=left_image.filename or "stereo_pair.jpg",
        original_media_path=str(left_path),
        annotated_media_path=str(annotated_path),
        depth_map_path=str(depth_path),
        disparity_map_path=str(disp_path),
        image_width=yolo_res["image_width"],
        image_height=yolo_res["image_height"],
        file_size_bytes=len(left_bytes) + len(right_bytes),
        num_detections=num_dets,
        avg_confidence=yolo_res["avg_confidence"],
        max_confidence=yolo_res["max_confidence"],
        confidence_threshold=conf,
        iou_threshold=iou_val,
        severity=stereo_meta["overall_severity"],
        severity_method=stereo_meta["severity_method"],
        estimated_distance_m=stereo_meta["median_distance_m"],
        latitude=lat,
        longitude=lon,
        location_source=loc_src,
        location_label=loc_lbl,
        processing_time_ms=yolo_res["processing_time_ms"],
        detections_json=json.dumps(enriched_dets),
        notes=stereo_meta.get("warning"),
    )
    history_service.create(db, record)

    detail = serialize_record_detail(record)
    detail["stereo_summary"] = {
        "baseline_cm": stereo_meta["baseline_cm"],
        "focal_length_mm": stereo_meta["focal_length_mm"],
        "focal_length_px": stereo_meta["focal_length_px"],
        "camera_height_m": stereo_meta["camera_height_m"],
        "min_distance_m": stereo_meta["min_distance_m"],
        "max_distance_m": stereo_meta["max_distance_m"],
        "median_distance_m": stereo_meta["median_distance_m"],
        "valid_disparity_ratio": stereo_meta["valid_disparity_ratio"],
        "hole_fill_method": stereo_meta["hole_fill_method"],
        "disparity_map_url": detail["disparity_map_url"],
        "depth_map_url": detail["depth_map_url"],
        "warning": stereo_meta.get("warning"),
    }
    return DetectionResponse(**detail)


@router.post("/detect/video", response_model=DetectionResponse)
async def detect_video(
    video: UploadFile = File(...),
    confidence: float = Form(default=DEFAULT_CONFIDENCE_THRESHOLD),
    iou: float = Form(default=DEFAULT_IOU_THRESHOLD),
    frame_stride: int = Form(default=DEFAULT_VIDEO_STRIDE),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    location_source: Optional[str] = Form(default=None),
    location_label: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    if not yolo_service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=yolo_service.load_error or "Trained YOLO model (best.pt) is not loaded.",
        )

    if not video.filename:
        raise HTTPException(status_code=400, detail="Missing video filename.")

    ext = Path(video.filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported video format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))}",
        )

    contents = await video.read()
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="Uploaded video file is empty.")
    if len(contents) > MAX_VIDEO_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Video exceeds maximum size limit of {MAX_VIDEO_SIZE_MB} MB.",
        )

    record_id = str(uuid.uuid4())
    upload_path = UPLOAD_DIR / f"{record_id}_original{ext}"
    upload_path.write_bytes(contents)

    conf = _clamp_conf(confidence)
    iou_val = _clamp_iou(iou)
    stride = max(1, min(30, int(frame_stride)))

    res = video_service.process_video(
        record_id=record_id,
        input_path=upload_path,
        conf_threshold=conf,
        iou_threshold=iou_val,
        frame_stride=stride,
    )
    if not res["success"]:
        upload_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=res["error"])

    lat, lon, loc_src, loc_lbl = _resolve_location(None, latitude, longitude, location_source, location_label)
    status = "pothole_detected" if res["num_detections"] > 0 else "no_detection"

    record = DetectionRecord(
        id=record_id,
        created_at=datetime.now(timezone.utc),
        source_type="video",
        status=status,
        road_condition=res["road_condition"],
        original_filename=video.filename,
        original_media_path=str(upload_path),
        annotated_media_path=res["annotated_video_path"],
        image_width=res["image_width"],
        image_height=res["image_height"],
        file_size_bytes=len(contents),
        num_detections=res["num_detections"],
        avg_confidence=res["avg_confidence"],
        max_confidence=res["max_confidence"],
        confidence_threshold=conf,
        iou_threshold=iou_val,
        severity=res["severity"],
        severity_method=res["severity_method"],
        latitude=lat,
        longitude=lon,
        location_source=loc_src,
        location_label=loc_lbl,
        processing_time_ms=res["processing_time_ms"],
        video_fps=res["video_fps"],
        video_duration_s=res["video_duration_s"],
        video_total_frames=res["video_total_frames"],
        video_processed_frames=res["video_processed_frames"],
        video_frames_with_potholes=res["video_frames_with_potholes"],
        video_timeline_json=json.dumps(res["video_timeline"]),
        keyframes_json=json.dumps(res["keyframes"]),
        detections_json=json.dumps(res["detections"]),
    )
    history_service.create(db, record)
    return DetectionResponse(**serialize_record_detail(record))


@router.post("/detect/frame", response_model=FrameDetectionResponse)
async def detect_live_frame(
    frame: UploadFile = File(...),
    confidence: float = Form(default=DEFAULT_CONFIDENCE_THRESHOLD),
    iou: float = Form(default=DEFAULT_IOU_THRESHOLD),
    save: bool = Form(default=False),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    location_source: Optional[str] = Form(default=None),
    location_label: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    """Low-latency endpoint for live webcam frames. Persists to DB only when save=true."""
    if not yolo_service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=yolo_service.load_error or "Trained YOLO model (best.pt) is not loaded.",
        )

    raw = await frame.read()
    img_bgr = decode_image_bgr(raw)
    if img_bgr is None:
        raise HTTPException(status_code=400, detail="Could not decode webcam frame.")

    conf = _clamp_conf(confidence)
    iou_val = _clamp_iou(iou)
    res = yolo_service.predict_bgr(img_bgr, conf_threshold=conf, iou_threshold=iou_val)
    if not res["success"]:
        raise HTTPException(status_code=500, detail=res["error"])

    saved_id: Optional[str] = None
    if save:
        record_id = str(uuid.uuid4())
        orig_path = UPLOAD_DIR / f"{record_id}_live.jpg"
        ann_path = RESULTS_DIR / f"{record_id}_live_annotated.jpg"
        cv2.imwrite(str(orig_path), img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        annotated = draw_detections_on_image(
            img_bgr,
            res["detections"],
            banner_text=f"LIVE | {res['num_detections']} pothole(s) | {res['processing_time_ms']:.0f}ms",
        )
        cv2.imwrite(str(ann_path), annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        lat, lon, loc_src, loc_lbl = _resolve_location(None, latitude, longitude, location_source, location_label)

        record = DetectionRecord(
            id=record_id,
            created_at=datetime.now(timezone.utc),
            source_type="live",
            status="pothole_detected" if res["num_detections"] > 0 else "no_detection",
            road_condition=res["road_condition"],
            original_filename=f"live_snapshot_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.jpg",
            original_media_path=str(orig_path),
            annotated_media_path=str(ann_path),
            image_width=res["image_width"],
            image_height=res["image_height"],
            file_size_bytes=len(raw),
            num_detections=res["num_detections"],
            avg_confidence=res["avg_confidence"],
            max_confidence=res["max_confidence"],
            confidence_threshold=conf,
            iou_threshold=iou_val,
            severity=res["severity"],
            severity_method=res["severity_method"],
            latitude=lat,
            longitude=lon,
            location_source=loc_src,
            location_label=loc_lbl,
            processing_time_ms=res["processing_time_ms"],
            detections_json=json.dumps(res["detections"]),
        )
        history_service.create(db, record)
        saved_id = record_id

    return FrameDetectionResponse(
        status="pothole_detected" if res["num_detections"] > 0 else "no_detection",
        road_condition=res["road_condition"],
        num_detections=res["num_detections"],
        avg_confidence=res["avg_confidence"],
        max_confidence=res["max_confidence"],
        severity=res["severity"],
        severity_method=res["severity_method"],
        processing_time_ms=res["processing_time_ms"],
        frame_width=res["image_width"],
        frame_height=res["image_height"],
        detections=res["detections"],
        saved_record_id=saved_id,
    )


@router.get("/detections", response_model=DetectionListResponse)
def list_detections(
    status: Optional[str] = Query(None),
    source_type: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    has_gps: Optional[bool] = Query(None),
    sort: str = Query("newest"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    items, total = history_service.list_records(
        db=db,
        status=status,
        source_type=source_type,
        severity=severity,
        search=search,
        has_gps=has_gps,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return DetectionListResponse(
        items=[serialize_record_item(r) for r in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/detections/{record_id}", response_model=DetectionResponse)
def get_detection(record_id: str, db: Session = Depends(get_db)):
    record = history_service.get_by_id(db, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Detection record not found.")
    return DetectionResponse(**serialize_record_detail(record))


@router.patch("/detections/{record_id}/location", response_model=DetectionResponse)
def update_detection_location(
    record_id: str,
    payload: LocationUpdateRequest,
    db: Session = Depends(get_db),
):
    record = history_service.update_location(
        db,
        record_id=record_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label,
    )
    if record is None:
        raise HTTPException(status_code=404, detail="Detection record not found.")
    return DetectionResponse(**serialize_record_detail(record))


@router.delete("/detections/{record_id}")
def delete_detection(record_id: str, db: Session = Depends(get_db)):
    ok = history_service.delete(db, record_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Detection record not found.")
    return {"deleted": True, "id": record_id}


@router.get("/detections/{record_id}/report")
def export_detection_report(
    record_id: str,
    format: str = Query("json", pattern="^(json|csv|html)$"),
    db: Session = Depends(get_db),
):
    record = history_service.get_by_id(db, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Detection record not found.")

    detail = serialize_record_detail(record)
    short_id = record_id[:8]

    if format == "json":
        return JSONResponse(
            content=detail,
            headers={"Content-Disposition": f'attachment; filename="roadguard_report_{short_id}.json"'},
        )

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([
            "record_id", "timestamp", "source_type", "filename", "detection_id",
            "class_name", "confidence", "severity", "severity_method",
            "x1", "y1", "x2", "y2", "area_ratio", "est_distance_m", "est_width_cm", "est_depth_cm",
            "latitude", "longitude",
        ])
        dets = detail["detections"]
        if not dets:
            writer.writerow([
                detail["id"], detail["created_at"], detail["source_type"], detail["original_filename"],
                "", "none", "", detail["severity"], detail["severity_method"],
                "", "", "", "", "", "", "", "",
                detail["latitude"] or "", detail["longitude"] or "",
            ])
        for d in dets:
            b = d["bbox"]
            writer.writerow([
                detail["id"], detail["created_at"], detail["source_type"], detail["original_filename"],
                d["detection_id"], d["class_name"], d["confidence"], d["severity"], d["severity_method"],
                b["x1"], b["y1"], b["x2"], b["y2"], b["area_ratio"],
                d.get("estimated_distance_m") or "", d.get("estimated_width_cm") or "", d.get("estimated_depth_cm") or "",
                detail["latitude"] or "", detail["longitude"] or "",
            ])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="roadguard_report_{short_id}.csv"'},
        )

    # Printable HTML report
    rows_html = ""
    for d in detail["detections"]:
        b = d["bbox"]
        dist_val = d.get("estimated_distance_m")
        dist_cell = f"{dist_val:.2f} m" if dist_val is not None else "—"
        rows_html += (
            f"<tr><td>#{d['detection_id']}</td><td>{html.escape(str(d['class_name']))}</td>"
            f"<td>{d['confidence']*100:.1f}%</td><td>{html.escape(str(d['severity']).upper())}</td>"
            f"<td>[{b['x1']}, {b['y1']}, {b['x2']}, {b['y2']}]</td>"
            f"<td>{b['area_ratio']*100:.2f}%</td>"
            f"<td>{dist_cell}</td></tr>"
        )
    if not rows_html:
        rows_html = '<tr><td colspan="7" style="text-align:center;color:#94a3b8;">No potholes detected above threshold.</td></tr>'

    loc_text = (
        f"{detail['latitude']:.6f}, {detail['longitude']:.6f} ({detail['location_source']})"
        if detail["latitude"] is not None and detail["longitude"] is not None
        else "Coordinates not available"
    )
    report_html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Road Safety Detection Report — {html.escape(short_id)}</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; background: #0a1114; color: #e6f1f5; padding: 32px; max-width: 960px; margin: 0 auto; }}
  h1 {{ color: #22d3ee; margin-bottom: 4px; }}
  .meta {{ color: #94a3b8; font-size: 13px; margin-bottom: 24px; }}
  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }}
  .card {{ background: #101b20; border: 1px solid #1e353d; padding: 14px; border-radius: 8px; }}
  .label {{ color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; }}
  .value {{ font-size: 18px; font-weight: 600; margin-top: 4px; color: #f8fafc; }}
  table {{ width: 100%; border-collapse: collapse; background: #101b20; border: 1px solid #1e353d; }}
  th, td {{ padding: 10px 12px; text-align: left; border-bottom: 1px solid #1e353d; font-size: 13px; }}
  th {{ color: #22d3ee; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }}
  .note {{ margin-top: 20px; font-size: 12px; color: #94a3b8; border-left: 3px solid #0891b2; padding-left: 12px; }}
</style>
</head>
<body>
  <h1>Pothole Detection &amp; Road Safety Report</h1>
  <div class="meta">
    NIT Jalandhar CSE Group 6 · Record ID: {html.escape(detail['id'])} · Generated: {html.escape(detail['created_at'])}
  </div>
  <div class="grid">
    <div class="card"><div class="label">Status</div><div class="value">{html.escape(detail['road_condition'])}</div></div>
    <div class="card"><div class="label">Detections</div><div class="value">{detail['num_detections']}</div></div>
    <div class="card"><div class="label">Severity</div><div class="value">{html.escape(detail['severity'].upper())}</div></div>
    <div class="card"><div class="label">Latency</div><div class="value">{detail['processing_time_ms'] or 0:.1f} ms</div></div>
  </div>
  <p style="font-size:13px;color:#cbd5e1;">
    <strong>Source:</strong> {html.escape(detail['source_type'].upper())} ·
    <strong>File:</strong> {html.escape(detail['original_filename'])} ·
    <strong>Location:</strong> {html.escape(loc_text)} ·
    <strong>Severity Method:</strong> {html.escape(detail['severity_method'])}
  </p>
  <h2 style="font-size:15px;color:#f8fafc;margin-top:24px;">Detected Pothole Regions</h2>
  <table>
    <thead><tr><th>ID</th><th>Class</th><th>Confidence</th><th>Severity</th><th>BBox (xyxy)</th><th>Area %</th><th>Est. Distance</th></tr></thead>
    <tbody>{rows_html}</tbody>
  </table>
  <div class="note">
    Note: Automated AI prediction from trained YOLOv8n (best.pt). Single-view severity uses a 2D bounding-box area heuristic;
    physical depth/distance requires calibrated binocular stereo imagery. Base paper reference: Guan et al. (2025), DOI 10.1016/j.jtte.2024.08.001.
  </div>
</body>
</html>"""
    return HTMLResponse(
        content=report_html,
        headers={"Content-Disposition": f'attachment; filename="roadguard_report_{short_id}.html"'},
    )


@router.get("/analytics", response_model=AnalyticsResponse)
def get_analytics(db: Session = Depends(get_db)):
    return AnalyticsResponse(**compute_analytics(db))


@router.get("/settings", response_model=SettingsPayload)
def get_settings(db: Session = Depends(get_db)):
    return SettingsPayload(**history_service.get_settings(db))


@router.put("/settings", response_model=SettingsPayload)
def update_settings(payload: SettingsPayload, db: Session = Depends(get_db)):
    updated = history_service.update_settings(db, payload.model_dump())
    return SettingsPayload(**updated)


@router.get("/media/{bucket}/{filename}")
def serve_media(bucket: str, filename: str):
    if bucket == "uploads":
        base = UPLOAD_DIR
    elif bucket == "results":
        base = RESULTS_DIR
    else:
        raise HTTPException(status_code=400, detail="Invalid media bucket.")

    target = safe_media_path(base, filename)
    if target is None:
        raise HTTPException(status_code=404, detail="Media file not found.")
    return FileResponse(str(target))
