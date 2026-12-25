@echo off
title RoadGuard AI — Pothole Detection System
cd /d "%~dp0backend"
echo Starting RoadGuard AI on http://localhost:8000 ...
start "" http://localhost:8000/
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
pause
