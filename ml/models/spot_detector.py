from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np


class SpotDetector:
    """Optional YOLO-based spot detector wrapper. Never generates synthetic boxes when unconfigured."""

    def __init__(self, checkpoint_path: str | Path | None = None):
        self.checkpoint_path = Path(checkpoint_path) if checkpoint_path else None
        self._model = None
        self.is_ready = False

        if self.checkpoint_path and self.checkpoint_path.exists():
            try:
                from ultralytics import YOLO  # type: ignore

                self._model = YOLO(str(self.checkpoint_path))
                self.is_ready = True
            except Exception:
                self._model = None
                self.is_ready = False

    def detect(self, rgb_image: np.ndarray, conf_threshold: float = 0.25) -> List[Dict[str, Any]]:
        if not self.is_ready or self._model is None:
            return []
        h, w = rgb_image.shape[:2]
        results = self._model.predict(source=rgb_image, conf=conf_threshold, verbose=False)
        detections: List[Dict[str, Any]] = []
        for r in results:
            if r.boxes is None:
                continue
            for box in r.boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                cls_idx = int(box.cls[0].item())
                label = r.names.get(cls_idx, f"spot_{cls_idx}")
                conf = float(box.conf[0].item())
                detections.append(
                    {
                        "label": str(label),
                        "confidence": round(conf, 4),
                        "bbox": [
                            round(max(0.0, x1 / w), 4),
                            round(max(0.0, y1 / h), 4),
                            round(max(0.0, (x2 - x1) / w), 4),
                            round(max(0.0, (y2 - y1) / h), 4),
                        ],
                    }
                )
        return detections
