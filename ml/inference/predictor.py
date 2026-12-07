from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from PIL import Image

from ml.models.spot_detector import SpotDetector
from ml.preprocessing.face_regions import REGION_LABELS, extract_region_crops, serialize_region_boxes
from ml.preprocessing.image_quality import FaceDetectionResult

CONCERN_CLASSES = (
    "acne",
    "pigmentation",
    "pores",
    "redness",
    "texture",
    "dryness",
    "darkCircles",
)

REGION_CONCERN_MAP: Dict[str, List[str]] = {
    "forehead": ["acne", "pigmentation", "pores", "texture", "dryness"],
    "underEyes": ["darkCircles", "dryness", "pigmentation"],
    "nose": ["pores", "redness", "acne", "texture"],
    "leftCheek": ["redness", "pigmentation", "pores", "acne", "dryness", "texture"],
    "rightCheek": ["redness", "pigmentation", "pores", "acne", "dryness", "texture"],
    "chin": ["acne", "texture", "pigmentation", "redness"],
}


class SkinAnalysisPredictor:
    """Real PyTorch inference service; reports unconfigured unless a trained checkpoint is loaded."""

    def __init__(self, checkpoint_path: str | Path, yolo_checkpoint_path: str | Path | None = None):
        self.checkpoint_path = Path(checkpoint_path)
        self.yolo_checkpoint_path = Path(yolo_checkpoint_path) if yolo_checkpoint_path else None
        self.spot_detector = SpotDetector(self.yolo_checkpoint_path)
        self.is_ready = False
        self._model = None
        self._device = None
        self._transform = None
        self._meta: Dict[str, Any] = {
            "configured": False,
            "trained": False,
            "status": "not_configured",
            "model_version": "untrained-no-checkpoint",
            "backbone": "efficientnet_b0",
            "supported_concerns": list(CONCERN_CLASSES),
            "yolo_spot_detector_configured": self.spot_detector.is_ready,
            "evaluation_metrics": None,
            "message": (
                "Skin analysis ML model is not configured. Place a trained PyTorch checkpoint "
                f"at {self.checkpoint_path.as_posix()} (see ml/README.md) to enable model inference."
            ),
        }
        self._load_checkpoint()

    def _load_checkpoint(self) -> None:
        if not self.checkpoint_path.exists():
            return
        try:
            import torch
            from ml.datasets.skin_dataset import build_transforms
            from ml.models.skin_classifier import DermaScanMultiLabelNet

            ckpt = torch.load(self.checkpoint_path, map_location="cpu", weights_only=False)
            if not isinstance(ckpt, dict) or not ckpt.get("trained"):
                self._meta["status"] = "untrained_checkpoint"
                self._meta["message"] = "Checkpoint file exists but is marked untrained."
                return

            backbone = ckpt.get("backbone", "efficientnet_b0")
            class_names = list(ckpt.get("class_names", CONCERN_CLASSES))
            image_size = int(ckpt.get("image_size", 224))
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

            model = DermaScanMultiLabelNet(
                backbone=backbone,
                num_classes=len(class_names),
                pretrained=False,
            )
            model.load_state_dict(ckpt["state_dict"])
            if "temperature" in ckpt:
                model.temperature.fill_(float(ckpt["temperature"]))
            model.to(device)
            model.eval()

            self._model = model
            self._device = device
            self._class_names = class_names
            self._transform = build_transforms(image_size=image_size, is_train=False)
            self.is_ready = True
            self._meta = {
                "configured": True,
                "trained": True,
                "status": "ready",
                "model_version": ckpt.get("model_version", self.checkpoint_path.stem),
                "backbone": backbone,
                "supported_concerns": class_names,
                "yolo_spot_detector_configured": self.spot_detector.is_ready,
                "evaluation_metrics": ckpt.get("evaluation_metrics"),
                "message": "Trained PyTorch model loaded and ready for inference.",
            }
        except Exception as exc:
            self.is_ready = False
            self._meta["status"] = "load_error"
            self._meta["message"] = f"Failed to load model checkpoint: {exc}"

    def metadata(self) -> Dict[str, Any]:
        return dict(self._meta)

    def predict(self, rgb_image: np.ndarray, face_result: FaceDetectionResult) -> Dict[str, Any]:
        if not self.is_ready or self._model is None or self._transform is None:
            raise RuntimeError(self._meta["message"])

        import torch

        h, w = rgb_image.shape[:2]
        if face_result.detected and face_result.bbox_norm:
            bx, by, bw, bh = face_result.bbox_norm
            x0, y0 = max(0, int(bx * w)), max(0, int(by * h))
            x1, y1 = min(w, max(x0 + 16, int((bx + bw) * w))), min(h, max(y0 + 16, int((by + bh) * h)))
            face_crop = rgb_image[y0:y1, x0:x1]
        else:
            face_crop = rgb_image

        region_crops = extract_region_crops(rgb_image, face_result)
        region_boxes = serialize_region_boxes(face_result)

        ordered_keys = ["__full__"] + [k for k in REGION_LABELS.keys() if k in region_crops]
        tensors = [self._transform(Image.fromarray(face_crop))]
        for rk in ordered_keys[1:]:
            tensors.append(self._transform(Image.fromarray(region_crops[rk])))

        batch = torch.stack(tensors, dim=0).to(self._device)
        with torch.inference_mode():
            probs = self._model.predict_proba(batch).cpu().numpy()

        full_probs = probs[0]
        confidence_scores: Dict[str, float] = {}
        concerns: Dict[str, int] = {}
        for idx, cname in enumerate(self._class_names):
            p = float(np.clip(full_probs[idx], 0.0, 1.0))
            confidence_scores[cname] = round(p, 4)
            concerns[cname] = int(round(p * 100))

        regions_out: List[Dict[str, Any]] = []
        for pos, rk in enumerate(ordered_keys[1:], start=1):
            r_probs = probs[pos]
            allowed = REGION_CONCERN_MAP.get(rk, self._class_names)
            r_scores: Dict[str, int] = {}
            for idx, cname in enumerate(self._class_names):
                if cname in allowed:
                    # Blend local region output with global face context
                    blended = 0.65 * float(r_probs[idx]) + 0.35 * float(full_probs[idx])
                    r_scores[cname] = int(round(np.clip(blended, 0.0, 1.0) * 100))
            vals = list(r_scores.values())
            health = int(max(15, min(98, round(100.0 - (sum(vals) / max(1, len(vals))) * 0.9))))
            top_c = max(r_scores.items(), key=lambda kv: kv[1])[0] if r_scores else None
            top_v = r_scores[top_c] if top_c else 0
            if top_v < 25:
                note = f"{REGION_LABELS.get(rk, rk)} shows minimal visible concern activity."
            elif top_v < 55:
                note = f"Mild-to-moderate visible {top_c} cues detected in {REGION_LABELS.get(rk, rk).lower()}."
            else:
                note = f"Pronounced visible {top_c} pattern detected in {REGION_LABELS.get(rk, rk).lower()}."

            regions_out.append(
                {
                    "key": rk,
                    "label": REGION_LABELS.get(rk, rk),
                    "box": region_boxes.get(rk),
                    "scores": r_scores,
                    "health": health,
                    "note": note,
                }
            )

        mean_concern = sum(concerns.values()) / max(1, len(concerns))
        overall = int(max(15, min(98, round(100.0 - mean_concern * 0.95))))
        detections = self.spot_detector.detect(rgb_image) if self.spot_detector.is_ready else []

        return {
            "concerns": concerns,
            "confidence_scores": confidence_scores,
            "overall": overall,
            "regions": regions_out,
            "detections": detections,
            "model_version": self._meta["model_version"],
        }


@lru_cache(maxsize=4)
def _cached_predictor(ckpt_str: str, mtime: float, yolo_str: str, yolo_mtime: float) -> SkinAnalysisPredictor:
    return SkinAnalysisPredictor(ckpt_str, yolo_str or None)


def get_predictor(
    checkpoint_path: str | Path,
    yolo_checkpoint_path: Optional[str | Path] = None,
) -> SkinAnalysisPredictor:
    p = Path(checkpoint_path)
    mtime = p.stat().st_mtime if p.exists() else -1.0
    yp = Path(yolo_checkpoint_path) if yolo_checkpoint_path else None
    ymtime = yp.stat().st_mtime if yp and yp.exists() else -1.0
    return _cached_predictor(str(p), mtime, str(yp) if yp else "", ymtime)
