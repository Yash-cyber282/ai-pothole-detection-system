"""Automated integration & unit tests for the FastAPI backend and real YOLOv8n inference."""

from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Point DB to a temporary test SQLite file before importing app
_tmp_db = Path(tempfile.gettempdir()) / "roadguard_test_suite.db"
if _tmp_db.exists():
    _tmp_db.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.as_posix()}"

from app.main import app  # noqa: E402

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"
SAMPLE_ROAD = FIXTURES_DIR / "sample_road.jpg"
SAMPLE_MULTI = FIXTURES_DIR / "sample_multi.jpg"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    if _tmp_db.exists():
        try:
            _tmp_db.unlink()
        except OSError:
            pass


def _make_synthetic_video_bytes(frame_path: Path, frames: int = 8) -> bytes:
    img = cv2.imread(str(frame_path))
    assert img is not None
    h, w = img.shape[:2]
    tmp_vid = Path(tempfile.gettempdir()) / "roadguard_test_clip.mp4"
    writer = cv2.VideoWriter(str(tmp_vid), cv2.VideoWriter_fourcc(*"mp4v"), 8.0, (w, h))
    for _ in range(frames):
        writer.write(img)
    writer.release()
    data = tmp_vid.read_bytes()
    tmp_vid.unlink(missing_ok=True)
    return data


def test_health_and_model_info(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["database_ok"] is True
    assert body["model_loaded"] is True
    assert body["model_filename"] == "best.pt"

    m = client.get("/api/model-info")
    assert m.status_code == 200
    minfo = m.json()
    assert minfo["available"] is True
    assert minfo["num_classes"] == 1
    assert "0" in minfo["class_names"]
    assert minfo["parameter_count"] > 1_000_000


def test_detect_image_and_crud_lifecycle(client: TestClient):
    assert SAMPLE_ROAD.exists()
    with open(SAMPLE_ROAD, "rb") as f:
        r = client.post(
            "/api/detect/image",
            files={"image": ("sample_road.jpg", f, "image/jpeg")},
            data={"confidence": "0.35", "latitude": "31.3959", "longitude": "75.5358", "location_label": "NITJ Gate Test"},
        )
    assert r.status_code == 200, r.text
    det = r.json()
    assert det["source_type"] == "image"
    assert det["num_detections"] >= 1
    assert det["latitude"] == pytest.approx(31.3959, abs=1e-4)
    assert det["longitude"] == pytest.approx(75.5358, abs=1e-4)
    assert det["annotated_media_url"].startswith("/api/media/results/")

    rec_id = det["id"]

    # Retrieve annotated media
    media = client.get(det["annotated_media_url"])
    assert media.status_code == 200
    assert len(media.content) > 1000

    # List & filter
    lst = client.get("/api/detections", params={"has_gps": "true"})
    assert lst.status_code == 200
    assert any(i["id"] == rec_id for i in lst.json()["items"])

    # Update location
    upd = client.patch(
        f"/api/detections/{rec_id}/location",
        json={"latitude": 31.3965, "longitude": 75.5365, "location_label": "Updated Test Pin"},
    )
    assert upd.status_code == 200
    assert upd.json()["location_label"] == "Updated Test Pin"

    # Export reports (json, csv, html)
    for fmt in ("json", "csv", "html"):
        rep = client.get(f"/api/detections/{rec_id}/report", params={"format": fmt})
        assert rep.status_code == 200
        assert len(rep.content) > 50

    # Analytics reflects live DB + real 50-epoch curve + base paper benchmarks
    ana = client.get("/api/analytics")
    assert ana.status_code == 200
    adata = ana.json()
    assert adata["summary"]["total_scans"] >= 1
    assert len(adata["model_training_curve"]) == 50
    assert len(adata["base_paper_benchmarks"]["detection_models"]) == 4

    # Delete record
    dres = client.delete(f"/api/detections/{rec_id}")
    assert dres.status_code == 200
    assert client.get(f"/api/detections/{rec_id}").status_code == 404


def test_detect_stereo_pair(client: TestClient):
    img = cv2.imread(str(SAMPLE_MULTI))
    assert img is not None
    # Create a horizontally shifted right view to test the StereoSGBM pipeline end-to-end
    M = np.float32([[1, 0, -14], [0, 1, 0]])
    right = cv2.warpAffine(img, M, (img.shape[1], img.shape[0]))
    ok_l, buf_l = cv2.imencode(".jpg", img)
    ok_r, buf_r = cv2.imencode(".jpg", right)
    assert ok_l and ok_r

    r = client.post(
        "/api/detect/stereo",
        files={
            "left_image": ("left.jpg", buf_l.tobytes(), "image/jpeg"),
            "right_image": ("right.jpg", buf_r.tobytes(), "image/jpeg"),
        },
        data={"confidence": "0.35", "baseline_cm": "23.5", "focal_length_mm": "8.0"},
    )
    assert r.status_code == 200, r.text
    det = r.json()
    assert det["source_type"] == "stereo"
    assert det["stereo_summary"] is not None
    assert det["depth_map_url"] is not None
    assert det["disparity_map_url"] is not None
    client.delete(f"/api/detections/{det['id']}")


def test_detect_video_and_live_frame(client: TestClient):
    # Live frame (unsaved)
    raw_img = SAMPLE_ROAD.read_bytes()
    fr = client.post(
        "/api/detect/frame",
        files={"frame": ("frame.jpg", raw_img, "image/jpeg")},
        data={"confidence": "0.35", "save": "false"},
    )
    assert fr.status_code == 200
    assert fr.json()["saved_record_id"] is None
    assert fr.json()["num_detections"] >= 1

    # Video upload
    vid_bytes = _make_synthetic_video_bytes(SAMPLE_ROAD, frames=6)
    vr = client.post(
        "/api/detect/video",
        files={"video": ("clip.mp4", vid_bytes, "video/mp4")},
        data={"confidence": "0.35", "frame_stride": "2"},
    )
    assert vr.status_code == 200, vr.text
    vdet = vr.json()
    assert vdet["source_type"] == "video"
    assert vdet["video_processed_frames"] >= 2
    assert len(vdet["video_timeline"]) >= 2
    client.delete(f"/api/detections/{vdet['id']}")


def test_invalid_uploads_and_settings(client: TestClient):
    # Invalid extension
    bad_ext = client.post(
        "/api/detect/image",
        files={"image": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # Corrupt image bytes with valid extension
    bad_img = client.post(
        "/api/detect/image",
        files={"image": ("broken.jpg", b"not-a-real-jpeg", "image/jpeg")},
    )
    assert bad_img.status_code == 400

    # Path traversal protection
    trav = client.get("/api/media/uploads/..%2F..%2Fmain.py")
    assert trav.status_code in (400, 404)

    # Settings roundtrip
    s_get = client.get("/api/settings")
    assert s_get.status_code == 200
    payload = s_get.json()
    payload["default_confidence_threshold"] = 0.45
    s_put = client.put("/api/settings", json=payload)
    assert s_put.status_code == 200
    assert s_put.json()["default_confidence_threshold"] == 0.45
