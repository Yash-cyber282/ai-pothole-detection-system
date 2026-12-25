---
title: RoadGuard AI Backend
emoji: 🛣️
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 8000
pinned: false
---

# RoadGuard AI — FastAPI + YOLOv8n (`best.pt`) Backend

Serves the pothole detection REST API (`/api/*`) using the trained `best.pt` YOLOv8n model, OpenCV (`StereoSGBM` + video pipeline), FFmpeg, and SQLite.

## Required Files in This Space
Upload these items from `backend/` to the root of your Hugging Face Space:
- `README.md` (this file)
- `Dockerfile`
- `requirements.txt`
- `app/` (entire folder)
- `best.pt` (your trained YOLOv8n checkpoint)

## Endpoints
- `GET /api/health` — Verify `model_loaded: true` and `database_ok: true`
- `GET /docs` — Interactive Swagger API docs
