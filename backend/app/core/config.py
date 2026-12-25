"""Centralized environment-driven configuration for the backend."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import List

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/
PROJECT_ROOT = BASE_DIR.parent  # project root

# Load backend/.env then root .env if present
load_dotenv(BASE_DIR / ".env")
load_dotenv(PROJECT_ROOT / ".env", override=False)

# Writable config dirs for Ultralytics / Matplotlib (falls back to temp dir in containers)
_tmp_cache = Path(tempfile.gettempdir()) / "roadguard_cache"
try:
    CACHE_DIR = PROJECT_ROOT / ".cache"
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    (CACHE_DIR / "ultralytics").mkdir(parents=True, exist_ok=True)
    (CACHE_DIR / "matplotlib").mkdir(parents=True, exist_ok=True)
except OSError:
    CACHE_DIR = _tmp_cache
    (CACHE_DIR / "ultralytics").mkdir(parents=True, exist_ok=True)
    (CACHE_DIR / "matplotlib").mkdir(parents=True, exist_ok=True)

os.environ.setdefault("YOLO_CONFIG_DIR", str(CACHE_DIR / "ultralytics"))
os.environ.setdefault("MPLCONFIGDIR", str(CACHE_DIR / "matplotlib"))

# Storage paths
UPLOAD_DIR = BASE_DIR / "uploads"
RESULTS_DIR = BASE_DIR / "results"
DB_DIR = BASE_DIR / "app" / "database"

for _d in (UPLOAD_DIR, RESULTS_DIR, DB_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# Model resolution order (uses existing best.pt without downloading random replacements)
_env_model = os.getenv("MODEL_PATH", "best.pt")
MODEL_SEARCH_PATHS: List[Path] = [
    Path(_env_model) if Path(_env_model).is_absolute() else (BASE_DIR / _env_model),
    BASE_DIR / "best.pt",
    PROJECT_ROOT / "best.pt",
    PROJECT_ROOT / "models" / "best.pt",
]


def resolve_model_path() -> Path:
    for candidate in MODEL_SEARCH_PATHS:
        if candidate.exists() and candidate.is_file():
            return candidate.resolve()
    return (BASE_DIR / _env_model).resolve()


MODEL_PATH: Path = resolve_model_path()

# Database URL (SQLite default; PostgreSQL supported via env var)
DEFAULT_SQLITE_URL = f"sqlite:///{(DB_DIR / 'pothole_monitoring.db').as_posix()}"
DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL)

# Detection defaults
DEFAULT_CONFIDENCE_THRESHOLD: float = float(os.getenv("DEFAULT_CONFIDENCE_THRESHOLD", "0.40"))
DEFAULT_IOU_THRESHOLD: float = float(os.getenv("DEFAULT_IOU_THRESHOLD", "0.45"))
MIN_CONFIDENCE_THRESHOLD: float = 0.05
MAX_CONFIDENCE_THRESHOLD: float = 0.95

# Upload & video limits
MAX_IMAGE_SIZE_MB: int = int(os.getenv("MAX_IMAGE_SIZE_MB", "25"))
MAX_IMAGE_SIZE_BYTES: int = MAX_IMAGE_SIZE_MB * 1024 * 1024
MAX_VIDEO_SIZE_MB: int = int(os.getenv("MAX_VIDEO_SIZE_MB", "150"))
MAX_VIDEO_SIZE_BYTES: int = MAX_VIDEO_SIZE_MB * 1024 * 1024
DEFAULT_VIDEO_STRIDE: int = max(1, int(os.getenv("DEFAULT_VIDEO_STRIDE", "2")))
MAX_VIDEO_PROCESSED_FRAMES: int = int(os.getenv("MAX_VIDEO_PROCESSED_FRAMES", "900"))

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}

# Binocular stereo defaults (Guan et al., 2025 — Table 13: Sony IMX307)
STEREO_BASELINE_CM: float = float(os.getenv("STEREO_BASELINE_CM", "23.5"))
STEREO_FOCAL_LENGTH_MM: float = float(os.getenv("STEREO_FOCAL_LENGTH_MM", "8.0"))
STEREO_SENSOR_WIDTH_MM: float = float(os.getenv("STEREO_SENSOR_WIDTH_MM", "5.37"))
STEREO_CAMERA_HEIGHT_M: float = float(os.getenv("STEREO_CAMERA_HEIGHT_M", "1.4"))

# Server & CORS
API_HOST: str = os.getenv("API_HOST", "0.0.0.0")
API_PORT: int = int(os.getenv("API_PORT", "8000"))
CORS_ORIGINS: List[str] = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000,https://ai-pothole-detection-system.vercel.app",
    ).split(",")
    if origin.strip()
]

# Annotation palette (BGR for OpenCV)
SEVERITY_COLORS_BGR = {
    "low": (232, 217, 86),       # Cyan #56D9E8
    "medium": (36, 191, 251),    # Amber #FBBF24
    "high": (113, 113, 248),     # Red #F87171
    "none": (153, 211, 52),      # Emerald #34D399
}

APP_VERSION = "2.0.0"
APP_TITLE = "AI-Based Pothole Detection & Road Safety Monitoring System"
