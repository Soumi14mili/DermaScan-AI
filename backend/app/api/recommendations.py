from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.entities import Product, Recommendation, SkinAnalysis, User
from app.services.recommendation_service import (
    REMEDY_DISCLAIMER,
    build_home_remedies,
    derive_effective_concerns,
    score_and_filter_products,
    seed_verified_products_if_empty,
)

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])


class GenerateRecommendationRequest(BaseModel):
    scan_id: Optional[str] = None


@router.post("/generate")
def generate_recommendations(
    payload: GenerateRecommendationRequest,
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
    scored, fallbacks = score_and_filter_products(products, concerns, user.profile, include_excluded=True)
    allergies = list(user.profile.allergies or []) if user.profile else []
    sensitivity = user.profile.sensitivity if user.profile else "low"
    home_remedies = build_home_remedies(concerns, allergies, sensitivity)

    eligible_ids = [r["product"]["id"] for r in scored if not r["excluded"]]
    reasons_map = {r["product"]["id"]: r["reasons"] for r in scored}

    if target_scan:
        rec_row = Recommendation(
            user_id=user.id,
            scan_id=target_scan.id,
            recommended_products=eligible_ids,
            recommendation_reasons=reasons_map,
            ingredient_fallbacks=fallbacks,
        )
        db.add(rec_row)
        db.commit()

    return {
        "scanId": target_scan.id if target_scan else None,
        "basedOn": "latest_scan" if target_scan else "user_profile_goals",
        "concerns": concerns,
        "recommendations": scored,
        "ingredientFallbacks": fallbacks,
        "homeRemedies": home_remedies,
        "remedyDisclaimer": REMEDY_DISCLAIMER,
        "note": (
            "Recommendations are ranked from verified Indian and global products matching your skin profile and excluding reported allergens."
            if eligible_ids
            else "No verified catalog products matched all strict allergen/budget constraints; showing ingredient-level guidance and home alternatives instead."
        ),
    }


@router.get("/{scan_id}")
def get_recommendations_for_scan(
    scan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return generate_recommendations(GenerateRecommendationRequest(scan_id=scan_id), user=user, db=db)
