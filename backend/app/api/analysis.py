from __future__ import annotations

import sys
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, settings
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.database.session import get_db
from app.models.entities import SkinAnalysis, User
from app.schemas.analysis import (
    QualityValidationResponse,
    RegionBoxOut,
    ScanHistoryResponse,
    ScanOut,
)
from app.services.vision_service import (
    build_preview_regions_payload,
    encode_thumbnail_data_url,
    run_quality_and_landmarks,
)

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

DISCLAIMER_TEXT = (
    "This AI-generated assessment identifies visible cosmetic patterns only. "
    "It does not diagnose medical conditions or replace professional dermatological advice."
)


def serialize_scan(scan: SkinAnalysis) -> ScanOut:
    conf_scores = dict(scan.confidence_scores or {})
    avg_conf = (
        round(sum(float(v) for v in conf_scores.values()) / max(1, len(conf_scores)), 4)
        if conf_scores
        else 0.0
    )
    return ScanOut(
        id=scan.id,
        userId=scan.user_id,
        createdAt=scan.created_at,
        image=scan.thumbnail_data_url if scan.image_retained else None,
        imageRetained=scan.image_retained,
        source=scan.source,
        quality=scan.image_quality,
        overall=scan.overall_score,
        concerns=scan.visual_concerns or {},
        confidenceScores=conf_scores,
        confidence=avg_conf,
        regions=scan.facial_regions or [],
        detections=scan.detections or [],
        modelVersion=scan.model_version,
        modelConfigured=scan.model_configured,
        disclaimer=DISCLAIMER_TEXT,
    )


async def _read_and_validate_upload(file: UploadFile) -> bytes:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file type. Please upload a JPG, PNG, or WEBP facial image.",
        )
    raw = await file.read()
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_ENTITY_TOO_LARGE
            if hasattr(status, "HTTP_413_CONTENT_ENTITY_TOO_LARGE")
            else 413,
            detail=f"Image exceeds {settings.max_upload_MB if hasattr(settings, 'max_upload_MB') else settings.MAX_UPLOAD_MB} MB limit.",
        )
    return raw


@router.post("/validate-quality", response_model=QualityValidationResponse)
@limiter.limit(settings.RATE_LIMIT_SCAN)
async def validate_quality_endpoint(
    request: Request,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    raw = await _read_and_validate_upload(file)
    try:
        _rgb, quality_report, face_res, region_boxes = run_quality_and_landmarks(raw)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    face_box = None
    if face_res.bbox_norm:
        bx, by, bw, bh = face_res.bbox_norm
        face_box = RegionBoxOut(x=bx, y=by, w=bw, h=bh)

    return QualityValidationResponse(
        quality=quality_report,
        faceBox=face_box,
        landmarks=[[float(x), float(y)] for x, y in face_res.landmarks_norm],
        regions={k: RegionBoxOut(**v) for k, v in region_boxes.items()},
    )


@router.post("/scan", response_model=ScanOut, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.RATE_LIMIT_SCAN)
async def run_skin_scan(
    request: Request,
    file: UploadFile = File(...),
    source: str = Form("upload"),
    processing_consent: bool = Form(False),
    retain_image_consent: bool = Form(False),
    allow_low_quality: bool = Form(False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not processing_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit consent to temporary facial image processing is required before running analysis.",
        )

    raw = await _read_and_validate_upload(file)
    try:
        rgb, quality_report, face_res, region_boxes = run_quality_and_landmarks(raw)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if not quality_report["faceDetected"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "NO_FACE_DETECTED",
                "message": "No usable front-facing face detected. Please retake facing the camera in natural light.",
                "quality": quality_report,
            },
        )

    if not quality_report["passed"] and not allow_low_quality:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "QUALITY_CHECK_FAILED",
                "message": "Image quality checks did not pass. Retake in brighter, sharper conditions or explicitly confirm override.",
                "quality": quality_report,
            },
        )

    from ml.inference.predictor import get_predictor  # imported dynamically to reflect latest checkpoint state

    predictor = get_predictor(
        settings.MODEL_CHECKPOINT_PATH,
        yolo_checkpoint_path=settings.YOLO_CHECKPOINT_PATH,
    )
    if not predictor.is_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MODEL_NOT_CONFIGURED",
                "message": (
                    "The trained PyTorch skin analysis model is not configured yet. "
                    "Quality validation and facial region extraction succeeded, and no fake scores were generated."
                ),
                "modelStatus": predictor.metadata(),
                "quality": quality_report,
                "regions": build_preview_regions_payload(region_boxes),
            },
        )

    prediction = predictor.predict(rgb, face_res)
    thumb = encode_thumbnail_data_url(rgb) if retain_image_consent else None

    scan = SkinAnalysis(
        user_id=user.id,
        source="webcam" if source == "webcam" else "upload",
        visual_concerns=prediction["concerns"],
        confidence_scores=prediction["confidence_scores"],
        overall_score=prediction["overall"],
        facial_regions=prediction["regions"],
        detections=prediction.get("detections", []),
        image_quality=quality_report,
        model_version=prediction["model_version"],
        model_configured=True,
        processing_consent=True,
        image_retained=bool(retain_image_consent),
        thumbnail_data_url=thumb,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return serialize_scan(scan)


@router.get("/history", response_model=ScanHistoryResponse)
def get_scan_history(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SkinAnalysis)
        .filter(SkinAnalysis.user_id == user.id)
        .order_by(SkinAnalysis.created_at.desc())
        .all()
    )
    return ScanHistoryResponse(scans=[serialize_scan(r) for r in rows])


@router.get("/{scan_id}", response_model=ScanOut)
def get_scan_detail(
    scan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scan = (
        db.query(SkinAnalysis)
        .filter(SkinAnalysis.id == scan_id, SkinAnalysis.user_id == user.id)
        .first()
    )
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan report not found.")
    return serialize_scan(scan)


@router.delete("/{scan_id}")
def delete_scan(
    scan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scan = (
        db.query(SkinAnalysis)
        .filter(SkinAnalysis.id == scan_id, SkinAnalysis.user_id == user.id)
        .first()
    )
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan report not found.")
    db.delete(scan)
    db.commit()
    return {"ok": True, "deletedScanId": scan_id}
