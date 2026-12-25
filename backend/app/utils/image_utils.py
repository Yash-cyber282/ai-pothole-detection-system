"""Image validation, decoding, and OpenCV annotation rendering helpers."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

from app.core.config import SEVERITY_COLORS_BGR


def validate_image_bytes(image_bytes: bytes) -> Tuple[bool, str, Optional[Tuple[int, int]]]:
    """Verify bytes represent a valid decodable image and return (ok, error, (w, h))."""
    if not image_bytes:
        return False, "Uploaded image file is empty.", None
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(image_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            w, h = img.size
            if w <= 0 or h <= 0:
                return False, "Image has invalid dimensions.", None
            return True, "", (w, h)
    except Exception as exc:
        return False, f"Corrupt or unsupported image data: {exc}", None


def decode_image_bgr(image_bytes: bytes) -> Optional[np.ndarray]:
    """Decode raw bytes to an OpenCV BGR ndarray with EXIF orientation applied."""
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img = ImageOps.exif_transpose(img).convert("RGB")
            rgb = np.array(img)
            return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except Exception:
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def draw_detections_on_image(
    image_bgr: np.ndarray,
    detections: List[Dict[str, Any]],
    banner_text: Optional[str] = None,
) -> np.ndarray:
    """Draw severity-colored bounding boxes, labels, and subtle corner brackets."""
    canvas = image_bgr.copy()
    h, w = canvas.shape[:2]
    scale = max(0.45, min(1.0, min(w, h) / 900.0))
    thickness = max(2, int(round(min(w, h) / 360.0)))

    for det in detections:
        bbox = det["bbox"]
        x1 = max(0, int(round(bbox["x1"])))
        y1 = max(0, int(round(bbox["y1"])))
        x2 = min(w - 1, int(round(bbox["x2"])))
        y2 = min(h - 1, int(round(bbox["y2"])))

        sev = det.get("severity", "low").lower()
        color = SEVERITY_COLORS_BGR.get(sev, SEVERITY_COLORS_BGR["low"])

        # Main bounding rectangle
        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, thickness)

        # Corner bracket accents for surveillance HUD aesthetic
        corner_len = max(10, min(28, int(min(x2 - x1, y2 - y1) * 0.22)))
        ct = thickness + 1
        cv2.line(canvas, (x1, y1), (x1 + corner_len, y1), color, ct)
        cv2.line(canvas, (x1, y1), (x1, y1 + corner_len), color, ct)
        cv2.line(canvas, (x2, y1), (x2 - corner_len, y1), color, ct)
        cv2.line(canvas, (x2, y1), (x2, y1 + corner_len), color, ct)
        cv2.line(canvas, (x1, y2), (x1 + corner_len, y2), color, ct)
        cv2.line(canvas, (x1, y2), (x1, y2 - corner_len), color, ct)
        cv2.line(canvas, (x2, y2), (x2 - corner_len, y2), color, ct)
        cv2.line(canvas, (x2, y2), (x2, y2 - corner_len), color, ct)

        # Label text
        parts = [f"#{det['detection_id']} {det['class_name']}", f"{det['confidence'] * 100:.1f}%"]
        if det.get("estimated_distance_m") is not None:
            parts.append(f"{det['estimated_distance_m']:.1f}m")
        else:
            parts.append(sev.upper())
        label = " | ".join(parts)

        font = cv2.FONT_HERSHEY_SIMPLEX
        (tw, th), _ = cv2.getTextSize(label, font, scale, 1)
        pad_x, pad_y = 6, 4
        ly = y1 - 6 if y1 - th - 14 > 0 else y1 + th + 14
        cv2.rectangle(canvas, (x1, ly - th - pad_y), (min(w - 1, x1 + tw + pad_x * 2), ly + pad_y), color, -1)
        cv2.putText(canvas, label, (x1 + pad_x, ly - 1), font, scale, (7, 10, 14), max(1, int(round(scale * 2))), cv2.LINE_AA)

    if banner_text:
        font = cv2.FONT_HERSHEY_SIMPLEX
        (tw, th), _ = cv2.getTextSize(banner_text, font, 0.55, 1)
        cv2.rectangle(canvas, (10, 10), (tw + 26, th + 24), (10, 15, 20), -1)
        cv2.rectangle(canvas, (10, 10), (tw + 26, th + 24), (232, 217, 86), 1)
        cv2.putText(canvas, banner_text, (18, th + 17), font, 0.55, (240, 248, 250), 1, cv2.LINE_AA)

    return canvas


def safe_media_path(base_dir: Path, filename: str) -> Optional[Path]:
    """Safely resolve a single filename inside base_dir preventing path traversal."""
    safe_name = Path(filename).name
    if safe_name != filename or ".." in filename or "/" in filename or "\\" in filename:
        return None
    target = (base_dir / safe_name).resolve()
    try:
        target.relative_to(base_dir.resolve())
    except ValueError:
        return None
    return target if target.exists() and target.is_file() else None
