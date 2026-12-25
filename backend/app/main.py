"""FastAPI application entry point for the AI-Based Pothole Detection System."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.core.config import APP_TITLE, APP_VERSION, CORS_ORIGINS, PROJECT_ROOT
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

# Serve built React frontend from the same origin when frontend/dist exists
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path in ("docs", "redoc", "openapi.json"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (FRONTEND_DIST / full_path).resolve()
        try:
            candidate.relative_to(FRONTEND_DIST.resolve())
        except ValueError:
            raise HTTPException(status_code=404, detail="Not found")
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
else:
    @app.get("/")
    def root():
        return {
            "name": APP_TITLE,
            "version": APP_VERSION,
            "docs": "/docs",
            "health": "/api/health",
        }
