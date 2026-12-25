"""Singleton Ultralytics YOLO inference service using the existing trained best.pt."""

from __future__ import annotations

import logging
import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import torch

from app.core.config import MODEL_PATH, resolve_model_path
from app.services.severity_service import (
    classify_single_detection_severity,
    summarize_road_condition,
)

logger = logging.getLogger(__name__)


def _running_on_hf_zerogpu() -> bool:
    if os.getenv("SPACES_ZERO_GPU") or os.getenv("SPACE_ID"):
        return True
    try:
        import spaces  # noqa: F401
        return True
    except ImportError:
        return False


class YOLOService:
    """Loads best.pt once, caches metadata & training curves, and performs inference."""

    def __init__(self) -> None:
        self._model = None
        self._model_path: Path = MODEL_PATH
        self._loaded: bool = False
        self._load_error: Optional[str] = None
        # ZeroGPU only permits CUDA inside @spaces.GPU Gradio callbacks, so FastAPI routes run on CPU
        if _running_on_hf_zerogpu():
            self._device: str = "cpu"
        else:
            self._device: str = "cuda:0" if torch.cuda.is_available() else "cpu"
        self._class_names: Dict[int, str] = {}
        self._metadata: Dict[str, Any] = {}
        self._training_curve: List[Dict[str, Any]] = []

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    @property
    def model_path(self) -> Path:
        return self._model_path

    @property
    def device(self) -> str:
        return self._device

    @property
    def class_names(self) -> Dict[int, str]:
        return self._class_names

    @property
    def training_curve(self) -> List[Dict[str, Any]]:
        return self._training_curve

    @property
    def metadata(self) -> Dict[str, Any]:
        return self._metadata

    def _extract_checkpoint_metadata(self, path: Path) -> None:
        """Safely inspect best.pt checkpoint dict for genuine training metadata & metrics."""
        try:
            ckpt = torch.load(str(path), map_location="cpu", weights_only=False)
            if not isinstance(ckpt, dict):
                return

            raw_model = ckpt.get("model")
            param_count = None
            if raw_model is not None and hasattr(raw_model, "parameters"):
                try:
                    param_count = sum(p.numel() for p in raw_model.parameters())
                except Exception:
                    param_count = None

            train_args = ckpt.get("train_args") or {}
            if not isinstance(train_args, dict):
                train_args = {}

            raw_metrics = ckpt.get("train_metrics") or {}
            clean_metrics: Dict[str, float] = {}
            if isinstance(raw_metrics, dict):
                for k, v in raw_metrics.items():
                    try:
                        clean_metrics[str(k)] = round(float(v), 5)
                    except (TypeError, ValueError):
                        pass

            # Extract epoch-by-epoch curves if present in checkpoint
            train_results = ckpt.get("train_results") or {}
            curve: List[Dict[str, Any]] = []
            if isinstance(train_results, dict) and isinstance(train_results.get("epoch"), list):
                epochs = train_results["epoch"]
                n = len(epochs)
                def _get(key: str, idx: int) -> Optional[float]:
                    vals = train_results.get(key)
                    if isinstance(vals, list) and idx < len(vals):
                        try:
                            return round(float(vals[idx]), 5)
                        except (TypeError, ValueError):
                            return None
                    return None

                for i in range(n):
                    curve.append({
                        "epoch": int(epochs[i]),
                        "train_box_loss": _get("train/box_loss", i),
                        "train_cls_loss": _get("train/cls_loss", i),
                        "train_dfl_loss": _get("train/dfl_loss", i),
                        "val_box_loss": _get("val/box_loss", i),
                        "val_cls_loss": _get("val/cls_loss", i),
                        "val_dfl_loss": _get("val/dfl_loss", i),
                        "precision": _get("metrics/precision(B)", i),
                        "recall": _get("metrics/recall(B)", i),
                        "mAP50": _get("metrics/mAP50(B)", i),
                        "mAP50_95": _get("metrics/mAP50-95(B)", i),
                    })

            self._training_curve = curve
            base_model = str(train_args.get("model", "yolov8n.pt"))
            arch = base_model.replace(".pt", "").upper() if base_model else "YOLO"

            self._metadata = {
                "model_size_mb": round(path.stat().st_size / (1024 * 1024), 2),
                "architecture": arch,
                "base_model": base_model,
                "task": str(train_args.get("task", "detect")),
                "ultralytics_version": str(ckpt.get("version", "")),
                "parameter_count": param_count,
                "input_size": int(train_args.get("imgsz", 640)),
                "training_date": str(ckpt.get("date", "")) or None,
                "training_args": {
                    "epochs": train_args.get("epochs"),
                    "batch": train_args.get("batch"),
                    "imgsz": train_args.get("imgsz"),
                    "optimizer": train_args.get("optimizer"),
                    "lr0": train_args.get("lr0"),
                    "patience": train_args.get("patience"),
                    "seed": train_args.get("seed"),
                    "mosaic": train_args.get("mosaic"),
                    "data_config": train_args.get("data"),
                },
                "training_metrics": clean_metrics,
            }
        except Exception as exc:
            logger.warning("Could not extract extended checkpoint metadata: %s", exc)

    def load_model(self) -> bool:
        """Load the trained best.pt model once. Never downloads a replacement."""
        if self._loaded and self._model is not None:
            return True

        resolved = resolve_model_path()
        self._model_path = resolved

        if not resolved.exists():
            self._load_error = (
                f"Trained model file not found. Place your best.pt in backend/best.pt "
                f"(checked path: {resolved.name})."
            )
            logger.error(self._load_error)
            return False

        try:
            # Extract training metadata first
            self._extract_checkpoint_metadata(resolved)

            from ultralytics import YOLO

            logger.info("Loading trained YOLO model from %s on device=%s", resolved, self._device)
            model = YOLO(str(resolved))
            raw_names = getattr(model, "names", None)
            if isinstance(raw_names, dict):
                self._class_names = {int(k): str(v) for k, v in raw_names.items()}
            elif isinstance(raw_names, list):
                self._class_names = {i: str(v) for i, v in enumerate(raw_names)}
            else:
                self._class_names = {0: "pothole"}

            self._model = model
            self._loaded = True
            self._load_error = None
            logger.info("YOLO model loaded successfully. Classes: %s", self._class_names)
            return True
        except Exception as exc:
            self._model = None
            self._loaded = False
            self._load_error = f"Failed to load model checkpoint ({resolved.name}): {exc}"
            logger.error(self._load_error, exc_info=True)
            return False

    def get_model_info(self) -> Dict[str, Any]:
        return {
            "available": self._loaded,
            "model_filename": self._model_path.name,
            "model_size_mb": self._metadata.get("model_size_mb"),
            "architecture": self._metadata.get("architecture"),
            "base_model": self._metadata.get("base_model"),
            "task": self._metadata.get("task"),
            "ultralytics_version": self._metadata.get("ultralytics_version"),
            "parameter_count": self._metadata.get("parameter_count"),
            "input_size": self._metadata.get("input_size"),
            "num_classes": len(self._class_names) if self._class_names else None,
            "class_names": {str(k): v for k, v in self._class_names.items()},
            "training_date": self._metadata.get("training_date"),
            "training_args": self._metadata.get("training_args", {}),
            "training_metrics": self._metadata.get("training_metrics", {}),
            "load_error": self._load_error,
            "device": self._device,
        }

    def predict_bgr(
        self,
        image_bgr: np.ndarray,
        conf_threshold: float = 0.40,
        iou_threshold: float = 0.45,
        imgsz: int = 640,
    ) -> Dict[str, Any]:
        """Run YOLO inference on a BGR OpenCV image array."""
        if not self._loaded or self._model is None:
            return {
                "success": False,
                "error": self._load_error or "Model is not loaded.",
                "detections": [],
                "num_detections": 0,
                "avg_confidence": None,
                "max_confidence": None,
                "severity": "none",
                "road_condition": "Unknown",
                "severity_method": "geometric_2d_heuristic",
                "processing_time_ms": 0.0,
                "image_width": 0,
                "image_height": 0,
            }

        if image_bgr is None or image_bgr.size == 0:
            return {
                "success": False,
                "error": "Empty or invalid image array passed to detector.",
                "detections": [],
                "num_detections": 0,
                "avg_confidence": None,
                "max_confidence": None,
                "severity": "none",
                "road_condition": "Unknown",
                "severity_method": "geometric_2d_heuristic",
                "processing_time_ms": 0.0,
                "image_width": 0,
                "image_height": 0,
            }

        h, w = image_bgr.shape[:2]
        img_area = float(max(1, w * h))

        try:
            start = time.perf_counter()
            results = self._model.predict(
                source=image_bgr,
                conf=conf_threshold,
                iou=iou_threshold,
                imgsz=imgsz,
                device=self._device,
                verbose=False,
            )
            elapsed_ms = (time.perf_counter() - start) * 1000.0

            detections: List[Dict[str, Any]] = []
            if results and len(results) > 0 and results[0].boxes is not None:
                boxes = results[0].boxes
                for idx, box in enumerate(boxes, start=1):
                    x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                    x1 = max(0.0, min(float(w), x1))
                    y1 = max(0.0, min(float(h), y1))
                    x2 = max(0.0, min(float(w), x2))
                    y2 = max(0.0, min(float(h), y2))
                    bw = max(0.0, x2 - x1)
                    bh = max(0.0, y2 - y1)
                    area_ratio = (bw * bh) / img_area

                    conf = float(box.conf[0])
                    cls_id = int(box.cls[0])
                    cls_name = self._class_names.get(cls_id, f"class_{cls_id}")

                    sev, sev_score, sev_method = classify_single_detection_severity(
                        area_ratio=area_ratio,
                        confidence=conf,
                    )

                    detections.append({
                        "detection_id": idx,
                        "class_id": cls_id,
                        "class_name": cls_name,
                        "confidence": round(conf, 4),
                        "bbox": {
                            "x1": round(x1, 2),
                            "y1": round(y1, 2),
                            "x2": round(x2, 2),
                            "y2": round(y2, 2),
                            "width": round(bw, 2),
                            "height": round(bh, 2),
                            "area_ratio": round(area_ratio, 5),
                        },
                        "severity": sev,
                        "severity_score": sev_score,
                        "severity_method": sev_method,
                        "estimated_distance_m": None,
                        "estimated_depth_cm": None,
                        "estimated_width_cm": None,
                    })

            avg_conf = round(sum(d["confidence"] for d in detections) / len(detections), 4) if detections else None
            max_conf = round(max(d["confidence"] for d in detections), 4) if detections else None
            overall_sev, road_cond, sev_method = summarize_road_condition(detections)

            return {
                "success": True,
                "error": None,
                "detections": detections,
                "num_detections": len(detections),
                "avg_confidence": avg_conf,
                "max_confidence": max_conf,
                "severity": overall_sev,
                "road_condition": road_cond,
                "severity_method": sev_method,
                "processing_time_ms": round(elapsed_ms, 2),
                "image_width": w,
                "image_height": h,
            }
        except Exception as exc:
            logger.error("YOLO inference error: %s", exc, exc_info=True)
            return {
                "success": False,
                "error": f"YOLO inference failed: {exc}",
                "detections": [],
                "num_detections": 0,
                "avg_confidence": None,
                "max_confidence": None,
                "severity": "error",
                "road_condition": "Analysis Failed",
                "severity_method": "geometric_2d_heuristic",
                "processing_time_ms": 0.0,
                "image_width": w,
                "image_height": h,
            }


# Global singleton instance
yolo_service = YOLOService()
