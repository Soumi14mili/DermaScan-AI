from __future__ import annotations

from typing import Dict

import numpy as np

from ml.preprocessing.image_quality import FaceDetectionResult

REGION_LABELS: Dict[str, str] = {
    "forehead": "Forehead",
    "underEyes": "Under-eye",
    "nose": "Nose / T-zone",
    "leftCheek": "Left cheek",
    "rightCheek": "Right cheek",
    "chin": "Chin & jaw",
}


def extract_region_crops(
    rgb: np.ndarray,
    face_result: FaceDetectionResult,
) -> Dict[str, np.ndarray]:
    """Crop RGB patches for each detected facial region."""
    if not face_result.detected or not face_result.region_boxes:
        return {}
    h, w = rgb.shape[:2]
    crops: Dict[str, np.ndarray] = {}
    for key, (bx, by, bw, bh) in face_result.region_boxes.items():
        x0 = max(0, int(bx * w))
        y0 = max(0, int(by * h))
        x1 = min(w, max(x0 + 8, int((bx + bw) * w)))
        y1 = min(h, max(y0 + 8, int((by + bh) * h)))
        crops[key] = rgb[y0:y1, x0:x1]
    return crops


def serialize_region_boxes(face_result: FaceDetectionResult) -> Dict[str, Dict[str, float]]:
    out: Dict[str, Dict[str, float]] = {}
    for key, (x, y, w, h) in face_result.region_boxes.items():
        out[key] = {"x": x, "y": y, "w": w, "h": h}
    return out
