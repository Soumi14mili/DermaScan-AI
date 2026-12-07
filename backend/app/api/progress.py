from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.analysis import serialize_scan
from app.core.security import get_current_user
from app.database.session import get_db
from app.models.entities import SkinAnalysis, User

router = APIRouter(prefix="/api/progress", tags=["progress"])

VARIABILITY_DISCLAIMER = (
    "Differences between scans can result from ambient lighting, camera optics, facial expression, "
    "and model variability. Numerical changes reflect visual pattern estimates and do not necessarily "
    "represent clinical improvement."
)


@router.get("/history")
def get_progress_history(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SkinAnalysis)
        .filter(SkinAnalysis.user_id == user.id)
        .order_by(SkinAnalysis.created_at.asc())
        .all()
    )
    scans = [serialize_scan(r) for r in rows]
    return {
        "scans": scans,
        "count": len(scans),
        "disclaimer": VARIABILITY_DISCLAIMER,
    }


@router.get("/compare")
def compare_two_scans(
    scan_a: Optional[str] = Query(default=None),
    scan_b: Optional[str] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SkinAnalysis)
        .filter(SkinAnalysis.user_id == user.id)
        .order_by(SkinAnalysis.created_at.asc())
        .all()
    )
    if len(rows) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least two saved scans are required for comparison.",
        )

    by_id = {r.id: r for r in rows}
    first = by_id.get(scan_a) if scan_a else rows[0]
    second = by_id.get(scan_b) if scan_b else rows[-1]
    if not first or not second:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requested scan not found.")

    c_a = first.visual_concerns or {}
    c_b = second.visual_concerns or {}
    all_keys = sorted(set(c_a.keys()) | set(c_b.keys()))
    deltas = {
        k: (int(c_b.get(k, 0)) - int(c_a.get(k, 0)))
        for k in all_keys
    }

    return {
        "scanA": serialize_scan(first),
        "scanB": serialize_scan(second),
        "overallDelta": int(second.overall_score - first.overall_score),
        "qualityDelta": int(second.image_quality.get("score", 0) - first.image_quality.get("score", 0)),
        "concernDeltas": deltas,
        "disclaimer": VARIABILITY_DISCLAIMER,
    }
