# AI-Based Pothole Detection and Road Safety Monitoring System

> **Dr. B. R. Ambedkar National Institute of Technology, Jalandhar**
> **Department of Computer Science and Engineering — Computer Vision Project (Group 6)**
> **Team:** Yash (Roll No. 24117041) · Sachin (Roll No. 24117031)
> **Base Paper:** Tian Guan, Jianyuan Cai, Yu Wang, Wei Yang, Xiaobo Chang, Yi Han (2025), *"Pavement pothole detection system based on deep learning and binocular vision"*, *Journal of Traffic and Transportation Engineering (English Edition)*, 12(4): 1100–1123. DOI: `10.1016/j.jtte.2024.08.001`

A complete, production-structured full-stack road safety monitoring application powered by our existing trained **YOLOv8n (`best.pt`)** pothole detector, featuring single-image and **binocular stereo ranging (`StereoSGBM`)**, video processing with **FFmpeg H.264 transcoding**, live webcam detection, transparent severity estimation, **EXIF GPS extraction & interactive Leaflet map**, persistent **SQLite / PostgreSQL** storage, live **Recharts analytics**, and downloadable **HTML / CSV / JSON** reports.

---

## Features

1. **Image Upload Detection** — Drag-and-drop road images (`JPG`, `JPEG`, `PNG`, `WEBP`, `BMP`) with configurable confidence and IoU thresholds, bounding boxes, and side-by-side comparison.
2. **Binocular Stereo Ranging (Base Paper Extension)** — Upload rectified Left/Right camera pairs to compute disparity and depth maps (`StereoSGBM` + hole-filling) and triangulate distance ($Z = b \cdot f / d$) using Sony IMX307 defaults (`b = 23.5 cm`, `f = 8.0 mm`).
3. **Video Upload Detection** — Frame-by-frame YOLOv8n analysis with configurable frame stride, H.264 MP4 output, detection timeline chart, and extracted keyframe snapshots.
4. **Live Webcam Detection** — Browser `getUserMedia` stream with real-time bounding-box canvas overlay and one-click snapshot saving to history & map.
5. **Transparent Severity Classification** — Explicitly distinguishes:
   - `geometric_2d_heuristic` (single-view images/video/live frames; 2D box area ratio + confidence, no fake physical depth claimed).
   - `stereo_depth_assisted` (calibrated binocular stereo pairs; combines estimated depth, width, and box area).
6. **GPS Extraction & Interactive Road Damage Map** — Automatic EXIF GPS parsing, browser geolocation, or manual coordinate tagging plotted on a dark Leaflet + OpenStreetMap view with severity filtering.
7. **Detection History & Reports** — Searchable, filterable, sortable history backed by SQLAlchemy (SQLite default, PostgreSQL supported via `DATABASE_URL`). Export any record as **HTML**, **CSV**, or **JSON**.
8. **Analytics Dashboard** — Live telemetry charts, real 50-epoch training/validation curves read directly from `best.pt`, and clearly attributed base-paper reference benchmarks (Guan et al., 2025).
9. **Settings & Diagnostics** — Persist default thresholds and stereo calibration parameters; inspect live model metadata and runtime health.

---

## Active Trained Model (`best.pt`)

The backend reuses the existing local checkpoint (`backend/best.pt` or root `best.pt`) without downloading random replacement models. Inspected checkpoint metadata:

| Property | Value |
| --- | --- |
| Architecture | YOLOv8n (`yolov8n.pt` base) |
| Task / Classes | `detect` · `{0: 'pothole'}` |
| Parameters | `3,138,003` (~6.2 MB) |
| Training | 50 epochs · `imgsz=640` · `batch=16` · `AdamW` |
| Validation `mAP@50` | `0.90781` |
| Validation `mAP@50-95` | `0.56243` |
| Precision / Recall | `0.89988` / `0.81856` |

> **Important:** `*.pt` model weights are excluded from Git via `.gitignore`. Place your trained `best.pt` in `backend/best.pt` (or the project root) before running.

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/routes.py          # REST API endpoints
│   │   ├── core/config.py         # Environment-driven configuration
│   │   ├── database/              # SQLAlchemy base & session (SQLite/PostgreSQL)
│   │   ├── models/detection.py    # ORM models (DetectionRecord, AppSetting)
│   │   ├── schemas/detection.py   # Pydantic v2 schemas
│   │   ├── services/              # YOLO, StereoSGBM, Video, Severity, History, Analytics
│   │   ├── utils/                 # EXIF GPS extractor & OpenCV rendering helpers
│   │   └── main.py                # FastAPI entry point & lifespan startup
│   ├── tests/
│   │   ├── fixtures/              # Real sample road images
│   │   └── test_api.py            # Automated pytest integration suite
│   ├── uploads/                   # Runtime uploaded media (gitignored)
│   ├── results/                   # Runtime annotated outputs (gitignored)
│   ├── best.pt                    # Trained YOLOv8n checkpoint (local, gitignored)
│   ├── Dockerfile
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/            # DetectionModal, LocationPicker, MetricCard, SeverityBadge
│   │   ├── hooks/useHealth.ts     # Live backend health polling
│   │   ├── layouts/DashboardLayout.tsx
│   │   ├── pages/                 # Overview, Live, Image/Stereo, Video, Map, History, Analytics, Settings
│   │   ├── services/api.ts        # Typed REST client
│   │   ├── types/index.ts         # Shared TypeScript interfaces
│   │   └── App.tsx                # Router
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Local Setup & Execution

### Prerequisites
- Python 3.10+ (tested on Python 3.11.9)
- Node.js 18+ (tested on Node v24.14.1)
- Optional: `ffmpeg` (for H.264 browser-compatible video output) and `opencv-contrib-python` (for WLS stereo filter; otherwise falls back to Telea inpainting + bilateral filter).

### 1. Backend (FastAPI + YOLOv8n)

```bash
cd backend
pip install -r requirements.txt
# Ensure best.pt is present at backend/best.pt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- API base: `http://localhost:8000`
- Interactive Swagger docs: `http://localhost:8000/docs`

### 2. Frontend (React + Vite + Tailwind)

```bash
cd frontend
npm install
npm run dev
```

- Dashboard UI: `http://localhost:5173` (Vite proxies `/api/*` to `http://127.0.0.1:8000`).

### 3. Docker Compose (Optional)

```bash
# Ensure backend/best.pt exists locally (mounted read-only into the backend container)
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API, database, model, FFmpeg, and stereo status |
| `GET` | `/api/model-info` | Active `best.pt` metadata, classes, and validation metrics |
| `POST` | `/api/detect/image` | Single-image YOLOv8n detection + EXIF/manual GPS |
| `POST` | `/api/detect/stereo` | Left/Right binocular YOLOv8n + StereoSGBM depth ranging |
| `POST` | `/api/detect/video` | Video frame-by-frame detection + timeline & keyframes |
| `POST` | `/api/detect/frame` | Low-latency live webcam frame inference (optional save) |
| `GET` | `/api/detections` | Filterable, searchable, paginated detection history |
| `GET` | `/api/detections/{id}` | Full detection record with bounding boxes & metadata |
| `PATCH` | `/api/detections/{id}/location` | Update GPS coordinates & location label |
| `DELETE` | `/api/detections/{id}` | Delete record and associated media files |
| `GET` | `/api/detections/{id}/report` | Download report (`?format=json\|csv\|html`) |
| `GET` | `/api/analytics` | Live DB telemetry + `best.pt` curve + paper benchmarks |
| `GET`/`PUT` | `/api/settings` | Retrieve or update persisted default thresholds |
| `GET` | `/api/media/{bucket}/{filename}` | Safe media file serving with path-traversal protection |

---

## Verified Test Results

- **Backend Integration Suite (`python -m pytest -v tests/test_api.py`)**: **5 passed** in `14.50s`
  - `test_health_and_model_info` — PASSED
  - `test_detect_image_and_crud_lifecycle` — PASSED (real `best.pt` inference, media retrieval, GPS update, HTML/CSV/JSON report export, analytics, deletion)
  - `test_detect_stereo_pair` — PASSED (StereoSGBM disparity & depth map generation)
  - `test_detect_video_and_live_frame` — PASSED (live webcam frame + synthetic MP4 video processing)
  - `test_invalid_uploads_and_settings` — PASSED (invalid extensions, corrupt bytes, path traversal block, settings persistence)
- **Frontend Build (`cd frontend && npx tsc --noEmit && npm run build`)**: **PASSED** (`dist/index.html`, CSS, and JS bundles built cleanly with zero TypeScript errors).

---

## Base Paper & Academic Attribution

All base-paper benchmarks shown in the Analytics dashboard (GASB-ShuffleNetV2 condition accuracy, PF-CenterNet AP@0.5, Stereo SGBM ranging error at 5–20 m, and Jetson Xavier NX latency) are reproduced strictly from **Guan et al. (2025)** (`DOI: 10.1016/j.jtte.2024.08.001`) and the **NIT Jalandhar Group 6 Project Report** as reference benchmarks — clearly separated from this application's live YOLOv8n (`best.pt`) metrics.
