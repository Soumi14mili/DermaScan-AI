from __future__ import annotations

import base64
import io
import sys
from pathlib import Path
from typing import Any, Dict, Tuple

from PIL import Image

from app.core.config import REPO_ROOT, settings

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.preprocessing.face_regions import REGION_LABELS, extract_region_crops, serialize_region_boxes
from ml.preprocessing.image_quality import (
    FaceDetectionResult,
    decode_and_normalize_image,
    validate_image_quality,
)


def encode_thumbnail_data_url(rgb_array, max_width: int = 480) -> str:
    """Create a compact JPEG data URL only when the user explicitly opts in to retention."""
    img = Image.fromarray(rgb_array)
    if img.width > max_width:
        ratio = max_width / float(img.width)
        img = img.resize((max_width, max(1, int(round(img.height * ratio)))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80, optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def run_quality_and_landmarks(
    raw_bytes: bytes,
) -> Tuple[Any, Dict[str, Any], FaceDetectionResult, Dict[str, Dict[str, float]]]:
    """Decode uploaded image in memory, run quality validation, and extract 6 facial regions."""
    rgb, width, height, _fmt = decode_and_normalize_image(raw_bytes, max_bytes=settings.max_upload_bytes)
    quality_report, face_result = validate_image_quality(rgb, width, height)
    region_boxes = serialize_region_boxes(face_result)
    return rgb, quality_report, face_result, region_boxes


def build_preview_regions_payload(region_boxes: Dict[str, Dict[str, float]]) -> list[dict]:
    return [
        {
            "key": k,
            "label": REGION_LABELS.get(k, k),
            "box": box,
            "scores": {},
            "health": 0,
            "note": "Region coordinates mapped from facial landmarks.",
        }
        for k, box in region_boxes.items()
    ]


__all__ = [
    "REGION_LABELS",
    "build_preview_regions_payload",
    "encode_thumbnail_data_url",
    "extract_region_crops",
    "run_quality_and_landmarks",
]
