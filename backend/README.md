---
title: RoadGuard AI Backend
emoji: 🛣️
colorFrom: indigo
colorTo: blue
sdk: gradio
app_file: app.py
pinned: false
---

# RoadGuard AI — Free Gradio + FastAPI (`best.pt`) Backend

Hosts the full **RoadGuard AI** FastAPI backend (`/api/*`) on Hugging Face Spaces' **free Gradio SDK** tier by mounting a minimal Gradio status/quick-test interface onto the existing FastAPI app.

## Files to Upload to Your Space
From `backend/`, upload:
- `README.md` (this file)
- `app.py` (Gradio + FastAPI entrypoint for free HF Spaces)
- `requirements.txt`
- `app/` (entire folder)
- `best.pt` (your trained YOLOv8n checkpoint)

## Endpoints
- `/` — Gradio status & quick-test UI
- `/api/health` — Verify `model_loaded: true` and `database_ok: true`
- `/api/detect/image` — Real `best.pt` pothole detection API used by Vercel frontend
- `/docs` — Interactive Swagger API docs
