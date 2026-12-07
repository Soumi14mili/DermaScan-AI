from __future__ import annotations

from typing import Literal, Sequence

import torch
import torch.nn as nn
from torchvision import models

from ml.datasets.skin_dataset import CONCERN_CLASSES

BackboneName = Literal["efficientnet_b0", "mobilenet_v3_large"]


class DermaScanMultiLabelNet(nn.Module):
    """Multi-label facial cosmetic concern model with calibrated temperature scaling."""

    def __init__(
        self,
        backbone: BackboneName = "efficientnet_b0",
        num_classes: int = len(CONCERN_CLASSES),
        pretrained: bool = True,
        dropout: float = 0.3,
    ):
        super().__init__()
        self.backbone_name = backbone
        self.num_classes = num_classes

        if backbone == "efficientnet_b0":
            weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained else None
            net = models.efficientnet_b0(weights=weights)
            in_features = net.classifier[1].in_features
            net.classifier = nn.Identity()
            self.encoder = net
        elif backbone == "mobilenet_v3_large":
            weights = models.MobileNet_V3_Large_Weights.DEFAULT if pretrained else None
            net = models.mobilenet_v3_large(weights=weights)
            in_features = net.classifier[0].in_features
            net.classifier = nn.Identity()
            self.encoder = net
        else:
            raise ValueError(f"Unsupported backbone: {backbone}")

        self.head = nn.Sequential(
            nn.Dropout(p=dropout),
            nn.Linear(in_features, 256),
            nn.SiLU(inplace=True),
            nn.Dropout(p=dropout * 0.5),
            nn.Linear(256, num_classes),
        )
        # Scalar temperature for post-hoc logit calibration
        self.register_buffer("temperature", torch.tensor(1.0, dtype=torch.float32))

    def freeze_backbone(self, freeze: bool = True) -> None:
        for p in self.encoder.parameters():
            p.requires_grad = not freeze

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feats = self.encoder(x)
        return self.head(feats)

    def predict_proba(self, x: torch.Tensor) -> torch.Tensor:
        logits = self.forward(x)
        temp = torch.clamp(self.temperature, min=0.05, max=10.0)
        return torch.sigmoid(logits / temp)


class MaskedMultiLabelBCEWithLogitsLoss(nn.Module):
    """BCEWithLogitsLoss supporting per-class pos_weight and missing-label masking."""

    def __init__(self, pos_weight: torch.Tensor | None = None):
        super().__init__()
        self.bce = nn.BCEWithLogitsLoss(reduction="none", pos_weight=pos_weight)

    def forward(self, logits: torch.Tensor, targets: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        if self.bce.pos_weight is not None and self.bce.pos_weight.device != logits.device:
            self.bce.pos_weight = self.bce.pos_weight.to(logits.device)
        loss = self.bce(logits, targets) * mask
        denom = torch.clamp(mask.sum(), min=1.0)
        return loss.sum() / denom
