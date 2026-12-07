from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, List, Optional, Sequence, Tuple

import numpy as np
import torch
from PIL import Image, ImageOps
from torch.utils.data import Dataset, WeightedRandomSampler
from torchvision import transforms

if TYPE_CHECKING:
    import pandas as pd

CONCERN_CLASSES: Tuple[str, ...] = (
    "acne",
    "pigmentation",
    "pores",
    "redness",
    "texture",
    "dryness",
    "darkCircles",
)

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


@dataclass
class SplitDataFrames:
    train: pd.DataFrame
    val: pd.DataFrame
    test: pd.DataFrame


def build_transforms(image_size: int = 224, is_train: bool = True) -> transforms.Compose:
    """Build deterministic or mildly augmented image transforms that preserve skin tone & redness cues."""
    if is_train:
        return transforms.Compose(
            [
                transforms.Resize((image_size + 16, image_size + 16)),
                transforms.RandomResizedCrop(image_size, scale=(0.85, 1.0)),
                transforms.RandomHorizontalFlip(p=0.5),
                transforms.RandomRotation(degrees=8),
                # Avoid aggressive hue/saturation jitter because redness and pigmentation rely on color fidelity
                transforms.ColorJitter(brightness=0.08, contrast=0.08),
                transforms.ToTensor(),
                transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
            ]
        )
    return transforms.Compose(
        [
            transforms.Resize((image_size, image_size)),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def create_subject_splits(
    df: pd.DataFrame,
    subject_col: str = "subject_id",
    val_size: float = 0.15,
    test_size: float = 0.15,
    random_state: int = 42,
) -> SplitDataFrames:
    """Split dataset strictly by subject_id so the same person never appears across train/val/test."""
    from sklearn.model_selection import GroupShuffleSplit

    if subject_col not in df.columns:
        raise ValueError(f"Manifest must include '{subject_col}' column to prevent subject leakage.")
    if df[subject_col].isna().any():
        raise ValueError(f"'{subject_col}' contains missing values.")

    unique_subjects = df[subject_col].nunique()
    if unique_subjects < 3:
        raise ValueError("At least 3 unique subjects are required to create train/val/test splits.")

    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_state)
    train_val_idx, test_idx = next(gss_test.split(df, groups=df[subject_col]))
    train_val_df = df.iloc[train_val_idx].reset_index(drop=True)
    test_df = df.iloc[test_idx].reset_index(drop=True)

    rel_val = val_size / max(1e-6, (1.0 - test_size))
    gss_val = GroupShuffleSplit(n_splits=1, test_size=rel_val, random_state=random_state + 1)
    train_idx, val_idx = next(gss_val.split(train_val_df, groups=train_val_df[subject_col]))
    train_df = train_val_df.iloc[train_idx].reset_index(drop=True)
    val_df = train_val_df.iloc[val_idx].reset_index(drop=True)

    # Assert zero subject leakage across all split pairs
    tr_subj = set(train_df[subject_col].unique())
    va_subj = set(val_df[subject_col].unique())
    te_subj = set(test_df[subject_col].unique())
    assert tr_subj.isdisjoint(va_subj), "Subject leakage detected between train and val!"
    assert tr_subj.isdisjoint(te_subj), "Subject leakage detected between train and test!"
    assert va_subj.isdisjoint(te_subj), "Subject leakage detected between val and test!"

    return SplitDataFrames(train=train_df, val=val_df, test=test_df)


def compute_pos_weights(
    df: pd.DataFrame,
    class_names: Sequence[str] = CONCERN_CLASSES,
    max_weight: float = 15.0,
) -> torch.Tensor:
    """Compute per-class positive weights (neg / pos) ignoring masked (-1 / NaN) labels."""
    weights: List[float] = []
    for cls in class_names:
        if cls not in df.columns:
            weights.append(1.0)
            continue
        vals = df[cls].dropna().to_numpy(dtype=np.float32)
        vals = vals[vals >= 0]
        pos = float((vals >= 0.5).sum())
        neg = float((vals < 0.5).sum())
        if pos <= 0 or neg <= 0:
            weights.append(1.0)
        else:
            weights.append(min(max_weight, max(0.5, neg / pos)))
    return torch.tensor(weights, dtype=torch.float32)


def build_balanced_sampler(
    df: pd.DataFrame,
    class_names: Sequence[str] = CONCERN_CLASSES,
) -> WeightedRandomSampler:
    """Build a sample-level weighted sampler prioritizing rare positive concern combinations."""
    sample_weights = np.ones(len(df), dtype=np.float64)
    for cls in class_names:
        if cls not in df.columns:
            continue
        col = df[cls].fillna(-1).to_numpy(dtype=np.float32)
        valid = col >= 0
        pos_count = max(1.0, float((col[valid] >= 0.5).sum()))
        inv_freq = len(df) / (2.0 * pos_count)
        sample_weights[valid & (col >= 0.5)] += min(8.0, inv_freq)
    return WeightedRandomSampler(
        weights=torch.from_numpy(sample_weights).double(),
        num_samples=len(df),
        replacement=True,
    )


class FacialSkinDataset(Dataset):
    """Multi-label facial cosmetic concern dataset supporting partially labelled manifests (-1 = masked)."""

    def __init__(
        self,
        df: pd.DataFrame,
        root_dir: str | Path = ".",
        class_names: Sequence[str] = CONCERN_CLASSES,
        transform: Optional[transforms.Compose] = None,
    ):
        self.df = df.reset_index(drop=True)
        self.root_dir = Path(root_dir)
        self.class_names = list(class_names)
        self.transform = transform or build_transforms(is_train=False)

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        row = self.df.iloc[idx]
        img_path = Path(str(row["image_path"]))
        if not img_path.is_absolute():
            img_path = self.root_dir / img_path
        with Image.open(img_path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            tensor = self.transform(im)

        targets = []
        mask = []
        for cls in self.class_names:
            val = row[cls] if cls in self.df.columns else -1.0
            try:
                fval = float(val)
                is_missing = val is None or math.isnan(fval) or fval < 0
            except (TypeError, ValueError):
                is_missing = True
                fval = -1.0
            if is_missing:
                targets.append(0.0)
                mask.append(0.0)
            else:
                targets.append(fval)
                mask.append(1.0)

        return (
            tensor,
            torch.tensor(targets, dtype=torch.float32),
            torch.tensor(mask, dtype=torch.float32),
        )
