from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


@dataclass
class FaceDetectionResult:
    detected: bool
    detector: str
    bbox_norm: Optional[Tuple[float, float, float, float]]  # x, y, w, h in [0, 1]
    landmarks_norm: List[Tuple[float, float]]
    region_boxes: Dict[str, Tuple[float, float, float, float]]


def decode_and_normalize_image(
    raw_bytes: bytes,
    max_bytes: int = 15 * 1024 * 1024,
) -> Tuple[np.ndarray, int, int, str]:
    """Validate image magic bytes/format, apply EXIF orientation, and return RGB uint8 array."""
    if not raw_bytes:
        raise ValueError("Uploaded image is empty.")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"Image exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img_format = (img.format or "").upper()
            if img_format not in ALLOWED_FORMATS:
                raise ValueError("Unsupported image format. Upload JPG, PNG, or WEBP.")
            img = ImageOps.exif_transpose(img).convert("RGB")
            rgb = np.asarray(img, dtype=np.uint8)
    except UnidentifiedImageError as exc:
        raise ValueError("File is not a valid image.") from exc

    height, width = rgb.shape[:2]
    return rgb, width, height, img_format


def _clamp_box(x: float, y: float, w: float, h: float) -> Tuple[float, float, float, float]:
    x = max(0.02, min(0.94, float(x)))
    y = max(0.02, min(0.94, float(y)))
    w = max(0.04, min(0.98 - x, float(w)))
    h = max(0.04, min(0.98 - y, float(h)))
    return (round(x, 4), round(y, 4), round(w, 4), round(h, 4))


def _regions_from_face_box(fx: float, fy: float, fw: float, fh: float) -> Dict[str, Tuple[float, float, float, float]]:
    return {
        "forehead": _clamp_box(fx + fw * 0.18, fy + fh * 0.04, fw * 0.64, fh * 0.22),
        "underEyes": _clamp_box(fx + fw * 0.14, fy + fh * 0.39, fw * 0.72, fh * 0.12),
        "nose": _clamp_box(fx + fw * 0.38, fy + fh * 0.34, fw * 0.24, fh * 0.31),
        "leftCheek": _clamp_box(fx + fw * 0.10, fy + fh * 0.50, fw * 0.28, fh * 0.23),
        "rightCheek": _clamp_box(fx + fw * 0.62, fy + fh * 0.50, fw * 0.28, fh * 0.23),
        "chin": _clamp_box(fx + fw * 0.28, fy + fh * 0.77, fw * 0.44, fh * 0.17),
    }


def _detect_with_mediapipe(rgb: np.ndarray) -> Optional[FaceDetectionResult]:
    try:
        import mediapipe as mp  # type: ignore
    except Exception:
        return None

    if not hasattr(mp, "solutions") or not hasattr(mp.solutions, "face_mesh"):
        return None

    try:
        with mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=2,
            refine_landmarks=True,
            min_detection_confidence=0.5,
        ) as mesh:
            results = mesh.process(rgb)
    except Exception:
        return None

    if not results.multi_face_landmarks:
        return FaceDetectionResult(
            detected=False,
            detector="mediapipe_face_mesh",
            bbox_norm=None,
            landmarks_norm=[],
            region_boxes={},
        )

    face = results.multi_face_landmarks[0].landmark
    xs = [lm.x for lm in face]
    ys = [lm.y for lm in face]
    min_x, max_x = max(0.0, min(xs)), min(1.0, max(xs))
    min_y, max_y = max(0.0, min(ys)), min(1.0, max(ys))
    fw, fh = max_x - min_x, max_y - min_y
    if fw < 0.12 or fh < 0.15:
        return FaceDetectionResult(
            detected=False,
            detector="mediapipe_face_mesh",
            bbox_norm=None,
            landmarks_norm=[],
            region_boxes={},
        )

    def box_from_indices(indices: List[int], pad_x: float = 0.02, pad_y: float = 0.02) -> Tuple[float, float, float, float]:
        lx = [face[i].x for i in indices if i < len(face)]
        ly = [face[i].y for i in indices if i < len(face)]
        x0, x1 = min(lx) - pad_x, max(lx) + pad_x
        y0, y1 = min(ly) - pad_y, max(ly) + pad_y
        return _clamp_box(x0, y0, x1 - x0, y1 - y0)

    region_boxes = {
        "forehead": box_from_indices([10, 109, 338, 67, 297, 107, 336], pad_x=0.02, pad_y=0.03),
        "underEyes": box_from_indices([111, 117, 118, 119, 340, 346, 347, 348], pad_x=0.02, pad_y=0.015),
        "nose": box_from_indices([168, 6, 197, 195, 5, 4, 48, 278], pad_x=0.02, pad_y=0.015),
        "leftCheek": box_from_indices([116, 123, 147, 187, 205, 50], pad_x=0.015, pad_y=0.015),
        "rightCheek": box_from_indices([345, 352, 376, 411, 425, 280], pad_x=0.015, pad_y=0.015),
        "chin": box_from_indices([152, 148, 176, 377, 400, 175, 199], pad_x=0.02, pad_y=0.015),
    }

    key_indices = [10, 152, 234, 454, 33, 263, 1, 61, 291, 107, 336, 118, 347, 187, 411]
    landmarks_norm = [(round(face[i].x, 4), round(face[i].y, 4)) for i in key_indices if i < len(face)]

    return FaceDetectionResult(
        detected=True,
        detector="mediapipe_face_mesh",
        bbox_norm=_clamp_box(min_x, min_y, fw, fh),
        landmarks_norm=landmarks_norm,
        region_boxes=region_boxes,
    )


def _detect_with_opencv(rgb: np.ndarray) -> FaceDetectionResult:
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    gray_eq = cv2.equalizeHist(gray)
    h, w = gray.shape[:2]

    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    face_cascade = cv2.CascadeClassifier(cascade_path)
    faces = face_cascade.detectMultiScale(
        gray_eq,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(max(48, w // 6), max(48, h // 6)),
    )

    if len(faces) == 0:
        return FaceDetectionResult(
            detected=False,
            detector="opencv_haar_frontalface",
            bbox_norm=None,
            landmarks_norm=[],
            region_boxes={},
        )

    x, y, fw, fh = max(faces, key=lambda b: int(b[2]) * int(b[3]))
    fx, fy, fwn, fhn = x / w, y / h, fw / w, fh / h

    roi_rgb = rgb[y : y + fh, x : x + fw]
    ycrcb = cv2.cvtColor(roi_rgb, cv2.COLOR_RGB2YCrCb)
    cr = ycrcb[:, :, 1]
    cb = ycrcb[:, :, 2]
    skin_mask = (cr > 130) & (cr < 185) & (cb > 75) & (cb < 138)
    skin_ratio = float(np.mean(skin_mask)) if skin_mask.size else 0.0

    eye_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye.xml")
    eyes = eye_cascade.detectMultiScale(gray_eq[y : y + int(fh * 0.65), x : x + fw], scaleFactor=1.1, minNeighbors=3)

    if len(eyes) == 0 and skin_ratio < 0.22:
        return FaceDetectionResult(
            detected=False,
            detector="opencv_haar_frontalface",
            bbox_norm=None,
            landmarks_norm=[],
            region_boxes={},
        )

    landmarks = [
        (round(fx + 0.5 * fwn, 4), round(fy + 0.16 * fhn, 4)),
        (round(fx + 0.32 * fwn, 4), round(fy + 0.38 * fhn, 4)),
        (round(fx + 0.68 * fwn, 4), round(fy + 0.38 * fhn, 4)),
        (round(fx + 0.5 * fwn, 4), round(fy + 0.56 * fhn, 4)),
        (round(fx + 0.25 * fwn, 4), round(fy + 0.60 * fhn, 4)),
        (round(fx + 0.75 * fwn, 4), round(fy + 0.60 * fhn, 4)),
        (round(fx + 0.5 * fwn, 4), round(fy + 0.86 * fhn, 4)),
    ]

    return FaceDetectionResult(
        detected=True,
        detector="opencv_haar_frontalface",
        bbox_norm=_clamp_box(fx, fy, fwn, fhn),
        landmarks_norm=landmarks,
        region_boxes=_regions_from_face_box(fx, fy, fwn, fhn),
    )


def detect_face_and_regions(rgb: np.ndarray) -> FaceDetectionResult:
    mp_res = _detect_with_mediapipe(rgb)
    if mp_res is not None:
        return mp_res
    return _detect_with_opencv(rgb)


def validate_image_quality(
    rgb: np.ndarray,
    width: int,
    height: int,
    face_result: Optional[FaceDetectionResult] = None,
) -> Tuple[Dict[str, Any], FaceDetectionResult]:
    """Run real OpenCV + face-detection quality gates on an RGB facial photograph."""
    if face_result is None:
        face_result = detect_face_and_regions(rgb)

    scale = min(1.0, 512.0 / max(1, width))
    sw = max(64, int(round(width * scale)))
    sh = max(64, int(round(height * scale)))
    resized = cv2.resize(rgb, (sw, sh), interpolation=cv2.INTER_AREA)
    gray_u8 = cv2.cvtColor(resized, cv2.COLOR_RGB2GRAY)
    gray = gray_u8.astype(np.float32)

    if face_result.detected and face_result.bbox_norm:
        bx, by, bw, bh = face_result.bbox_norm
        x0, y0 = max(0, int(bx * sw)), max(0, int(by * sh))
        x1, y1 = min(sw, max(x0 + 8, int((bx + bw) * sw))), min(sh, max(y0 + 8, int((by + bh) * sh)))
        roi = gray[y0:y1, x0:x1]
        roi_u8 = gray_u8[y0:y1, x0:x1]
    else:
        roi = gray
        roi_u8 = gray_u8

    mean_luma = float(np.mean(roi))
    std_contrast = float(np.std(roi))
    lap_var = float(cv2.Laplacian(roi_u8, cv2.CV_64F).var())

    mid_x = roi.shape[1] // 2
    left_mean = float(np.mean(roi[:, : max(1, mid_x)]))
    right_mean = float(np.mean(roi[:, max(1, mid_x) :]))
    lighting_delta = abs(left_mean - right_mean)

    min_side = min(width, height)
    res_status = "pass" if min_side >= 480 else ("warn" if min_side >= 300 else "fail")

    if face_result.detected and face_result.bbox_norm:
        area_ratio = face_result.bbox_norm[2] * face_result.bbox_norm[3]
        face_status = "pass" if area_ratio >= 0.08 else "warn"
        face_value = f"Detected ({int(round(area_ratio * 100))}% frame)"
        face_detail = "Usable front-facing face detected and 6 regions mapped."
    else:
        face_status = "fail"
        face_value = "No face found"
        face_detail = "No usable front-facing face detected. Face the camera directly in natural light."

    exp_status = (
        "pass"
        if 65.0 <= mean_luma <= 215.0
        else ("warn" if 45.0 <= mean_luma <= 232.0 else "fail")
    )
    sharp_status = "pass" if lap_var >= 40.0 else ("warn" if lap_var >= 15.0 else "fail")
    contrast_status = "pass" if std_contrast >= 28.0 else ("warn" if std_contrast >= 18.0 else "fail")
    balance_status = "pass" if lighting_delta < 22.0 else ("warn" if lighting_delta < 40.0 else "fail")

    checks = [
        {
            "key": "resolution",
            "label": "Resolution",
            "status": res_status,
            "value": f"{width}×{height}",
            "detail": (
                "Sufficient resolution for facial region mapping."
                if res_status == "pass"
                else "Low resolution — move closer or use a higher-resolution camera."
            ),
        },
        {
            "key": "face",
            "label": "Face detected",
            "status": face_status,
            "value": face_value,
            "detail": face_detail,
        },
        {
            "key": "lighting",
            "label": "Exposure",
            "status": exp_status,
            "value": f"{int(round((mean_luma / 255.0) * 100))}%",
            "detail": (
                "Underexposed — face a soft natural light source."
                if mean_luma < 65.0
                else (
                    "Overexposed — avoid harsh direct glare."
                    if mean_luma > 215.0
                    else "Natural, balanced exposure."
                )
            ),
        },
        {
            "key": "sharpness",
            "label": "Sharpness",
            "status": sharp_status,
            "value": f"{int(round(lap_var))} σ²",
            "detail": (
                "Sharp focus without significant motion blur."
                if sharp_status == "pass"
                else "Blurry capture — steady your device and clean the lens."
            ),
        },
        {
            "key": "contrast",
            "label": "Contrast",
            "status": contrast_status,
            "value": f"{int(round(std_contrast))}",
            "detail": (
                "Good tonal separation without heavy haze or filters."
                if contrast_status == "pass"
                else "Low contrast — remove beauty filters and harsh haze."
            ),
        },
        {
            "key": "balance",
            "label": "Even lighting",
            "status": balance_status,
            "value": f"Δ{int(round(lighting_delta))}",
            "detail": (
                "Even illumination across left and right facial halves."
                if balance_status == "pass"
                else "Uneven side shadow detected — face the light source directly."
            ),
        },
    ]

    weights = {"pass": 100, "warn": 65, "fail": 15}
    score = int(round(sum(weights[c["status"]] for c in checks) / len(checks)))
    passed = face_result.detected and not any(c["status"] == "fail" for c in checks)

    report = {
        "score": score,
        "passed": passed,
        "faceDetected": face_result.detected,
        "detector": face_result.detector,
        "checks": checks,
    }
    return report, face_result
