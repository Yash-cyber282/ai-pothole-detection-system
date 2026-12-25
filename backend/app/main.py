"""FastAPI application entry point for the AI-Based Pothole Detection System."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import APP_TITLE, APP_VERSION, CORS_ORIGINS
from app.database.session import init_db
from app.services.yolo_service import yolo_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s v%s", APP_TITLE, APP_VERSION)
    init_db()
    logger.info("Database schema ready.")

    loaded = yolo_service.load_model()
    if loaded:
        logger.info(
            "Loaded %s (%s) on %s with classes %s",
            yolo_service.model_path.name,
            yolo_service.metadata.get("architecture", "YOLO"),
            yolo_service.device,
            yolo_service.class_names,
        )
    else:
        logger.warning("Model unavailable at startup: %s", yolo_service.load_error)

    yield
    logger.info("Shutting down %s", APP_TITLE)


app = FastAPI(
    title=APP_TITLE,
    version=APP_VERSION,
    description=(
        "Full-stack pothole detection and road safety monitoring API powered by "
        "trained YOLOv8n (best.pt), OpenCV binocular stereo ranging (StereoSGBM), "
        "SQLite/PostgreSQL persistence, and EXIF GPS extraction."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/")
def root():
    return {
        "name": APP_TITLE,
        "version": APP_VERSION,
        "docs": "/docs",
        "health": "/api/health",
    }
