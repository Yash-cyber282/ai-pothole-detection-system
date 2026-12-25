"""Hugging Face Spaces (Free Gradio SDK) entrypoint mounting the existing FastAPI backend.

Allows hosting RoadGuard AI's full FastAPI + YOLOv8n (`best.pt`) REST API on
Hugging Face Spaces' free Gradio tier (no paid Docker required).
"""

from __future__ import annotations

import logging
import os
import socket

import cv2
import gradio as gr
import uvicorn

try:
    import spaces

    _gpu_decorator = spaces.GPU
except ImportError:
    def _gpu_decorator(fn):
        return fn

# Point writable dirs to /tmp for Hugging Face Spaces permissions
os.environ.setdefault("YOLO_CONFIG_DIR", "/tmp/ultralytics")
os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")

from app.main import app as fastapi_app  # noqa: E402
from app.services.yolo_service import yolo_service  # noqa: E402
from app.utils.image_utils import draw_detections_on_image  # noqa: E402

logger = logging.getLogger(__name__)


@_gpu_decorator
def _quick_detect(image_rgb, conf: float):
    if image_rgb is None:
        return None, "Upload a road image to test best.pt."
    if not yolo_service.is_loaded:
        yolo_service.load_model()
    if not yolo_service.is_loaded:
        return None, f"Model not loaded: {yolo_service.load_error}"

    bgr = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2BGR)
    res = yolo_service.predict_bgr(bgr, conf_threshold=float(conf))
    if not res["success"]:
        return None, f"Error: {res['error']}"

    banner = f"YOLOv8n | {res['num_detections']} pothole(s) | {res['road_condition']} | {res['processing_time_ms']:.0f}ms"
    annotated_bgr = draw_detections_on_image(bgr, res["detections"], banner_text=banner)
    annotated_rgb = cv2.cvtColor(annotated_bgr, cv2.COLOR_BGR2RGB)
    summary = (
        f"Status: {res['road_condition']} | "
        f"Detections: {res['num_detections']} | "
        f"Severity: {res['severity'].upper()} | "
        f"Latency: {res['processing_time_ms']:.1f} ms"
    )
    return annotated_rgb, summary


with gr.Blocks(title="RoadGuard AI Backend") as demo:
    gr.Markdown(
        "# RoadGuard AI — YOLOv8n (`best.pt`) API Backend\n"
        "This Space powers the REST API (`/api/*`) for **https://ai-pothole-detection-system.vercel.app/**.\n"
        "- Health check: `/api/health`\n"
        "- Swagger docs: `/docs`"
    )
    with gr.Row():
        inp = gr.Image(type="numpy", label="Quick Test: Upload Road Image")
        out = gr.Image(type="numpy", label="YOLOv8n Annotated Output")
    conf_slider = gr.Slider(0.10, 0.95, value=0.40, step=0.05, label="Confidence Threshold")
    btn = gr.Button("Run best.pt Detection", variant="primary")
    status_box = gr.Textbox(label="Result Summary")
    btn.click(_quick_detect, inputs=[inp, conf_slider], outputs=[out, status_box])


from app.api.routes import router as api_router  # noqa: E402

# Expose all FastAPI /api/* routes under /gradio_api/api/* so HF Spaces' Gradio 6 proxy forwards them cleanly
fastapi_app.include_router(api_router, prefix="/gradio_api/api")

# Remove fallback root route so Gradio owns "/" while /gradio_api/api/* routes stay reachable
fastapi_app.router.routes = [r for r in fastapi_app.router.routes if getattr(r, "path", None) != "/"]

app = gr.mount_gradio_app(fastapi_app, demo, path="/")


def _find_available_port(preferred: int) -> int:
    for candidate in (preferred, 7861, 7862, 8000):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", candidate)) != 0:
                return candidate
    return preferred


if __name__ == "__main__":
    preferred_port = int(os.getenv("PORT", os.getenv("GRADIO_SERVER_PORT", "7860")))
    chosen_port = _find_available_port(preferred_port)
    logger.info(
        "Launching Uvicorn on port %s (PORT=%s, GRADIO_SERVER_PORT=%s)",
        chosen_port,
        os.getenv("PORT"),
        os.getenv("GRADIO_SERVER_PORT"),
    )
    uvicorn.run(app, host="0.0.0.0", port=chosen_port)
