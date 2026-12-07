from __future__ import annotations

from typing import Any, Dict, List, Sequence, Tuple

import numpy as np
from scipy.optimize import minimize
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)


def _sigmoid(x: np.ndarray) -> np.ndarray:
    x_clipped = np.clip(x, -50.0, 50.0)
    return 1.0 / (1.0 + np.exp(-x_clipped))


def compute_ece(probs: np.ndarray, targets: np.ndarray, n_bins: int = 10) -> Tuple[float, List[Dict[str, Any]]]:
    """Compute Expected Calibration Error (ECE) and reliability bins."""
    if probs.size == 0:
        return 0.0, []
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    reliability: List[Dict[str, Any]] = []
    n = float(len(probs))

    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        in_bin = (probs >= lo) & (probs <= hi if i == n_bins - 1 else probs < hi)
        count = int(in_bin.sum())
        if count == 0:
            continue
        avg_conf = float(probs[in_bin].mean())
        avg_acc = float(targets[in_bin].mean())
        ece += (count / n) * abs(avg_acc - avg_conf)
        reliability.append(
            {
                "bin": f"{lo:.1f}-{hi:.1f}",
                "count": count,
                "mean_confidence": round(avg_conf, 4),
                "empirical_frequency": round(avg_acc, 4),
            }
        )
    return round(float(ece), 4), reliability


def fit_temperature_scaling(logits: np.ndarray, targets: np.ndarray, mask: np.ndarray) -> float:
    """Fit positive scalar temperature T minimizing masked binary cross-entropy on validation logits."""
    valid = mask > 0.5
    if not np.any(valid):
        return 1.0
    v_logits = logits[valid]
    v_targets = targets[valid]

    def nll(t_arr: np.ndarray) -> float:
        t = float(max(0.05, t_arr[0]))
        p = np.clip(_sigmoid(v_logits / t), 1e-6, 1.0 - 1e-6)
        return float(-np.mean(v_targets * np.log(p) + (1.0 - v_targets) * np.log(1.0 - p)))

    res = minimize(nll, x0=np.array([1.0]), bounds=[(0.1, 10.0)], method="L-BFGS-B")
    return round(float(res.x[0]), 4) if res.success else 1.0


def evaluate_multilabel_predictions(
    logits: np.ndarray,
    targets: np.ndarray,
    mask: np.ndarray,
    class_names: Sequence[str],
    threshold: float = 0.5,
    temperature: float = 1.0,
) -> Dict[str, Any]:
    """Compute per-class Precision, Recall, F1, ROC-AUC, PR-AUC, Confusion Matrix, and Calibration ECE."""
    probs = _sigmoid(logits / max(0.05, temperature))
    per_class: Dict[str, Any] = {}
    f1_scores: List[float] = []
    roc_aucs: List[float] = []
    eces: List[float] = []

    for c_idx, name in enumerate(class_names):
        valid = mask[:, c_idx] > 0.5
        if not np.any(valid):
            per_class[name] = {"support": 0, "status": "no_labeled_samples"}
            continue

        y_true = (targets[valid, c_idx] >= 0.5).astype(int)
        y_prob = probs[valid, c_idx]
        y_pred = (y_prob >= threshold).astype(int)

        cm = confusion_matrix(y_true, y_pred, labels=[0, 1]).tolist()
        prec = float(precision_score(y_true, y_pred, zero_division=0))
        rec = float(recall_score(y_true, y_pred, zero_division=0))
        f1 = float(f1_score(y_true, y_pred, zero_division=0))
        brier = float(brier_score_loss(y_true, y_prob))
        ece, bins = compute_ece(y_prob, y_true.astype(np.float32))

        has_both = len(np.unique(y_true)) == 2
        roc_auc = float(roc_auc_score(y_true, y_prob)) if has_both else None
        pr_auc = float(average_precision_score(y_true, y_prob)) if has_both else None

        f1_scores.append(f1)
        eces.append(ece)
        if roc_auc is not None:
            roc_aucs.append(roc_auc)

        per_class[name] = {
            "support": int(valid.sum()),
            "positives": int(y_true.sum()),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
            "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
            "pr_auc": round(pr_auc, 4) if pr_auc is not None else None,
            "brier_score": round(brier, 4),
            "ece": ece,
            "confusion_matrix_tn_fp_fn_tp": cm,
            "reliability_bins": bins,
        }

    return {
        "temperature": temperature,
        "threshold": threshold,
        "macro_f1": round(float(np.mean(f1_scores)), 4) if f1_scores else None,
        "macro_roc_auc": round(float(np.mean(roc_aucs)), 4) if roc_aucs else None,
        "mean_ece": round(float(np.mean(eces)), 4) if eces else None,
        "per_class": per_class,
    }
