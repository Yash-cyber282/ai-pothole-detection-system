"""Live database analytics + real best.pt training curves + cited base-paper benchmarks."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models.detection import DetectionRecord
from app.services.yolo_service import yolo_service

# Clearly attributed reference numbers reproduced from:
# Tian Guan et al., "Pavement pothole detection system based on deep learning and binocular vision",
# J. Traffic Transp. Eng. (Engl. Ed.) 2025; 12(4): 1100-1123, DOI: 10.1016/j.jtte.2024.08.001
# (also summarized in NIT Jalandhar CSE Group 6 Project Report & Poster).
BASE_PAPER_BENCHMARKS: Dict[str, Any] = {
    "citation": (
        "Tian Guan, Jianyuan Cai, Yu Wang, Wei Yang, Xiaobo Chang, Yi Han (2025). "
        "Pavement pothole detection system based on deep learning and binocular vision. "
        "J. Traffic Transp. Eng. (Engl. Ed.) 12(4): 1100–1123. DOI: 10.1016/j.jtte.2024.08.001"
    ),
    "group_info": {
        "institution": "Dr. B. R. Ambedkar National Institute of Technology, Jalandhar",
        "department": "Department of Computer Science and Engineering",
        "group": "Group 6",
        "members": [
            {"name": "Yash", "roll_no": "24117041"},
            {"name": "Sachin", "roll_no": "24117031"},
        ],
    },
    "datasets": {
        "condition_recognition_images": 6848,
        "condition_classes": ["Non-distressed pavement", "Severe pothole pavement", "Completely broken pavement"],
        "detection_annotated_images": 2029,
        "split_ratio": "3:1:1",
    },
    "condition_recognition_models": [
        {"model": "VGG16", "precision": 88.10, "recall": 86.55, "f1": 86.94, "accuracy": 86.55},
        {"model": "GoogleNet", "precision": 85.84, "recall": 86.66, "f1": 85.81, "accuracy": 86.70},
        {"model": "ResNet50", "precision": 97.22, "recall": 97.20, "f1": 97.21, "accuracy": 97.30},
        {"model": "ShuffleNetV2", "precision": 97.44, "recall": 97.42, "f1": 97.43, "accuracy": 97.51},
        {"model": "GASB-ShuffleNetV2", "precision": 98.57, "recall": 98.58, "f1": 98.58, "accuracy": 98.61},
    ],
    "detection_models": [
        {"model": "EfficientDet", "params_m": 87.24, "ap50": 44.01, "source": "Base Paper Table 10"},
        {"model": "YOLOv4", "params_m": 63.93, "ap50": 60.36, "source": "Base Paper Table 10"},
        {"model": "CenterNet", "params_m": 32.66, "ap50": 79.33, "source": "Base Paper Table 10"},
        {"model": "PF-CenterNet", "params_m": 47.70, "ap50": 80.26, "source": "Base Paper Table 10"},
    ],
    "stereo_ranging_error": [
        {"distance_m": 5, "measured_avg_m": 4.9902, "abs_error_m": 0.2021, "relative_error_pct": 3.89},
        {"distance_m": 8, "measured_avg_m": 7.7617, "abs_error_m": 0.3600, "relative_error_pct": 4.43},
        {"distance_m": 10, "measured_avg_m": 9.3639, "abs_error_m": 0.7337, "relative_error_pct": 7.27},
        {"distance_m": 15, "measured_avg_m": 13.5687, "abs_error_m": 1.4965, "relative_error_pct": 9.93},
        {"distance_m": 20, "measured_avg_m": 17.2961, "abs_error_m": 2.7528, "relative_error_pct": 13.73},
    ],
    "pipeline_latency_ms": {
        "condition_recognition": 9.96,
        "pothole_detection": 54.21,
        "distance_measurement": 41.74,
        "total": 111.11,
        "hardware": "NVIDIA Jetson Xavier NX + TensorRT",
    },
    "note": (
        "These figures are reproduced strictly from Guan et al. (2025) and Group 6 Report as "
        "reference benchmarks — NOT as independently reproduced measurements by this web app."
    ),
}


def compute_analytics(db: Session) -> Dict[str, Any]:
    records: List[DetectionRecord] = db.query(DetectionRecord).all()

    total_scans = len(records)
    positive_scans = sum(1 for r in records if r.status == "pothole_detected")
    negative_scans = sum(1 for r in records if r.status == "no_detection")
    total_potholes = sum(r.num_detections for r in records)
    geolocated_count = sum(1 for r in records if r.latitude is not None and r.longitude is not None)

    avg_confs = [r.avg_confidence for r in records if r.avg_confidence is not None]
    latencies = [r.processing_time_ms for r in records if r.processing_time_ms is not None and r.source_type != "video"]

    severity_counts = Counter(r.severity for r in records)
    source_counts = Counter(r.source_type for r in records)

    # Confidence histogram across all individual detected boxes
    bins = [(0.0, 0.3), (0.3, 0.45), (0.45, 0.6), (0.6, 0.75), (0.75, 0.9), (0.9, 1.01)]
    bin_labels = ["0–30%", "30–45%", "45–60%", "60–75%", "75–90%", "90–100%"]
    hist_counts = [0] * len(bins)

    for r in records:
        try:
            dets = json.loads(r.detections_json or "[]")
            for d in dets:
                c = float(d.get("confidence", 0.0))
                for i, (lo, hi) in enumerate(bins):
                    if lo <= c < hi:
                        hist_counts[i] += 1
                        break
        except Exception:
            pass

    confidence_histogram = [
        {"range": label, "count": cnt} for label, cnt in zip(bin_labels, hist_counts)
    ]

    # Daily timeline
    daily_scans: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"date": "", "scans": 0, "potholes": 0})
    for r in records:
        day = r.created_at.strftime("%Y-%m-%d")
        daily_scans[day]["date"] = day
        daily_scans[day]["scans"] += 1
        daily_scans[day]["potholes"] += r.num_detections
    timeline_daily = sorted(daily_scans.values(), key=lambda x: x["date"])

    # Average latency by source
    latency_buckets: Dict[str, List[float]] = defaultdict(list)
    for r in records:
        if r.processing_time_ms is not None:
            latency_buckets[r.source_type].append(r.processing_time_ms)
    latency_by_source = [
        {"source": src, "avg_ms": round(sum(vals) / len(vals), 1), "count": len(vals)}
        for src, vals in sorted(latency_buckets.items())
    ]

    return {
        "summary": {
            "total_scans": total_scans,
            "positive_scans": positive_scans,
            "negative_scans": negative_scans,
            "total_potholes_detected": total_potholes,
            "geolocated_records": geolocated_count,
            "avg_confidence": round(sum(avg_confs) / len(avg_confs), 4) if avg_confs else None,
            "avg_image_latency_ms": round(sum(latencies) / len(latencies), 1) if latencies else None,
            "detection_rate_pct": round((positive_scans / total_scans) * 100.0, 1) if total_scans else 0.0,
        },
        "severity_breakdown": [
            {"name": "High", "key": "high", "count": severity_counts.get("high", 0)},
            {"name": "Medium", "key": "medium", "count": severity_counts.get("medium", 0)},
            {"name": "Low", "key": "low", "count": severity_counts.get("low", 0)},
            {"name": "None", "key": "none", "count": severity_counts.get("none", 0)},
        ],
        "source_breakdown": [
            {"source": s, "count": c} for s, c in sorted(source_counts.items())
        ],
        "confidence_histogram": confidence_histogram,
        "timeline_daily": timeline_daily,
        "latency_by_source": latency_by_source,
        "model_training_curve": yolo_service.training_curve,
        "model_final_metrics": yolo_service.metadata.get("training_metrics", {}),
        "base_paper_benchmarks": BASE_PAPER_BENCHMARKS,
    }
