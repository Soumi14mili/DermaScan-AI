from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.entities import Product, Routine, RoutineLog, SkinAnalysis, User
from app.services.recommendation_service import (
    derive_effective_concerns,
    score_and_filter_products,
    seed_verified_products_if_empty,
)
from app.services.routine_service import generate_routine_plan

router = APIRouter(prefix="/api/routines", tags=["routines"])


class GenerateRoutineRequest(BaseModel):
    scan_id: Optional[str] = None


class UpdateRoutineRequest(BaseModel):
    toggleStepId: Optional[str] = None
    dateKey: Optional[str] = None
    am: Optional[List[Dict[str, Any]]] = None
    pm: Optional[List[Dict[str, Any]]] = None


def _today_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _serialize_routine(r: Routine) -> Dict[str, Any]:
    return {
        "id": r.id,
        "scanId": r.scan_id,
        "am": r.morning_routine or [],
        "pm": r.evening_routine or [],
        "weekly": r.weekly_routine or [],
        "conflictsSeparated": r.conflicts_separated or [],
        "patchTestGuidance": r.patch_test_guidance,
        "createdAt": r.created_at,
        "updatedAt": r.updated_at,
    }


def _logs_map(db: Session, user_id: str) -> Dict[str, List[str]]:
    logs = db.query(RoutineLog).filter(RoutineLog.user_id == user_id).all()
    return {l.date_key: list(l.completed_steps or []) for l in logs}


@router.post("/generate")
def generate_routine(
    payload: GenerateRoutineRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    seed_verified_products_if_empty(db)
    target_scan: Optional[SkinAnalysis] = None
    if payload.scan_id:
        target_scan = (
            db.query(SkinAnalysis)
            .filter(SkinAnalysis.id == payload.scan_id, SkinAnalysis.user_id == user.id)
            .first()
        )
        if not target_scan:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan report not found.")
    else:
        target_scan = (
            db.query(SkinAnalysis)
            .filter(SkinAnalysis.user_id == user.id)
            .order_by(SkinAnalysis.created_at.desc())
            .first()
        )

    concerns = derive_effective_concerns(user, target_scan.visual_concerns if target_scan else None)
    products = db.query(Product).filter(Product.active == True).all()  # noqa: E712
    scored, _ = score_and_filter_products(products, concerns, user.profile, include_excluded=False)
    sensitivity = user.profile.sensitivity if user.profile else "low"
    plan = generate_routine_plan(scored, concerns, sensitivity=sensitivity)

    routine = Routine(
        user_id=user.id,
        scan_id=target_scan.id if target_scan else None,
        morning_routine=plan["am"],
        evening_routine=plan["pm"],
        weekly_routine=plan["weekly"],
        conflicts_separated=plan["conflictsSeparated"],
        patch_test_guidance=plan["patchTestGuidance"],
    )
    db.add(routine)
    db.commit()
    db.refresh(routine)

    logs = _logs_map(db, user.id)
    today = _today_key()
    return {
        "routine": _serialize_routine(routine),
        "completedToday": logs.get(today, []),
        "routineLog": logs,
    }


@router.get("")
def get_my_routine(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    routine = (
        db.query(Routine)
        .filter(Routine.user_id == user.id)
        .order_by(Routine.created_at.desc())
        .first()
    )
    if not routine:
        return generate_routine(GenerateRoutineRequest(), user=user, db=db)

    logs = _logs_map(db, user.id)
    today = _today_key()
    return {
        "routine": _serialize_routine(routine),
        "completedToday": logs.get(today, []),
        "routineLog": logs,
    }


@router.put("/{routine_id}")
def update_routine(
    routine_id: str,
    payload: UpdateRoutineRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    routine = db.query(Routine).filter(Routine.id == routine_id, Routine.user_id == user.id).first()
    if not routine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Routine not found.")

    if payload.am is not None:
        routine.morning_routine = payload.am
    if payload.pm is not None:
        routine.evening_routine = payload.pm

    if payload.toggleStepId:
        dk = payload.dateKey or _today_key()
        log_row = (
            db.query(RoutineLog)
            .filter(RoutineLog.user_id == user.id, RoutineLog.date_key == dk)
            .first()
        )
        if not log_row:
            log_row = RoutineLog(user_id=user.id, date_key=dk, completed_steps=[payload.toggleStepId])
            db.add(log_row)
        else:
            cur = list(log_row.completed_steps or [])
            if payload.toggleStepId in cur:
                cur = [x for x in cur if x != payload.toggleStepId]
            else:
                cur.append(payload.toggleStepId)
            log_row.completed_steps = cur

    db.commit()
    db.refresh(routine)
    logs = _logs_map(db, user.id)
    today = _today_key()
    return {
        "routine": _serialize_routine(routine),
        "completedToday": logs.get(today, []),
        "routineLog": logs,
    }
