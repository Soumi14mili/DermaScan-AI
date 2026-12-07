from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.security import require_admin
from app.database.session import get_db
from app.models.entities import Product, SkinAnalysis, SkinProfile, User
from app.services.recommendation_service import (
    CONCERN_LABELS,
    seed_verified_products_if_empty,
    serialize_product,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])

ALLOWED_CATEGORIES = {
    "cleanser",
    "toner",
    "serum",
    "exfoliant",
    "treatment",
    "moisturizer",
    "sunscreen",
    "eye",
    "mask",
}


class AdminUserUpdateRequest(BaseModel):
    status: Optional[Literal["active", "suspended"]] = None
    role: Optional[Literal["user", "admin"]] = None


class AdminProductCreateRequest(BaseModel):
    id: Optional[str] = Field(default=None, max_length=64)
    name: str = Field(min_length=2, max_length=200)
    brand: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=40)
    tone: str = Field(default="#efe6d8", max_length=32)
    size: str = Field(default="50 ml", max_length=40)
    price: float = Field(gt=0, le=2000)
    texture: str = Field(default="Lotion", max_length=80)
    description: str = Field(default="", max_length=2000)
    usageInstructions: str = Field(default="", max_length=2000)
    ingredients: List[str] = Field(default_factory=list)
    incompatibilities: List[str] = Field(default_factory=list)
    targets: List[str] = Field(default_factory=list)
    skinTypes: List[str] = Field(default_factory=lambda: ["normal"])
    fragranceFree: bool = True
    vegan: bool = False
    sourceUrl: str = Field(min_length=8, max_length=500)
    imageUrl: Optional[str] = Field(default=None, max_length=500)
    verified: bool = True
    active: bool = True

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        val = v.strip().lower()
        if val not in ALLOWED_CATEGORIES:
            raise ValueError(f"Unsupported category '{v}'.")
        return val

    @field_validator("sourceUrl")
    @classmethod
    def validate_source_url(cls, v: str) -> str:
        val = v.strip()
        if not (val.startswith("https://") or val.startswith("http://")):
            raise ValueError("sourceUrl must start with https:// or http://.")
        return val


class AdminProductUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    brand: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[str] = Field(default=None, min_length=2, max_length=40)
    tone: Optional[str] = Field(default=None, max_length=32)
    size: Optional[str] = Field(default=None, max_length=40)
    price: Optional[float] = Field(default=None, gt=0, le=2000)
    texture: Optional[str] = Field(default=None, max_length=80)
    description: Optional[str] = Field(default=None, max_length=2000)
    usageInstructions: Optional[str] = Field(default=None, max_length=2000)
    ingredients: Optional[List[str]] = None
    incompatibilities: Optional[List[str]] = None
    targets: Optional[List[str]] = None
    skinTypes: Optional[List[str]] = None
    fragranceFree: Optional[bool] = None
    vegan: Optional[bool] = None
    sourceUrl: Optional[str] = Field(default=None, min_length=8, max_length=500)
    imageUrl: Optional[str] = Field(default=None, max_length=500)
    verified: Optional[bool] = None
    active: Optional[bool] = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        val = v.strip().lower()
        if val not in ALLOWED_CATEGORIES:
            raise ValueError(f"Unsupported category '{v}'.")
        return val

    @field_validator("sourceUrl")
    @classmethod
    def validate_source_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        val = v.strip()
        if not (val.startswith("https://") or val.startswith("http://")):
            raise ValueError("sourceUrl must start with https:// or http://.")
        return val


def _serialize_admin_user(u: User, scan_count: int) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "status": u.status,
        "skinType": u.profile.selected_skin_type if u.profile else "normal",
        "scanCount": int(scan_count),
        "createdAt": u.created_at.isoformat() if u.created_at else "",
    }


def _scan_counts_by_user(db: Session) -> Dict[str, int]:
    rows = db.query(SkinAnalysis.user_id, func.count(SkinAnalysis.id)).group_by(SkinAnalysis.user_id).all()
    return {uid: int(cnt) for uid, cnt in rows}


@router.get("/dashboard")
def get_admin_dashboard(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seed_verified_products_if_empty(db)
    from ml.inference.predictor import get_predictor

    total_users = db.query(func.count(User.id)).scalar() or 0
    active_users = db.query(func.count(User.id)).filter(User.status == "active").scalar() or 0

    scans = db.query(
        SkinAnalysis.created_at,
        SkinAnalysis.overall_score,
        SkinAnalysis.visual_concerns,
        SkinAnalysis.image_quality,
        SkinAnalysis.image_retained,
    ).all()

    total_scans = len(scans)
    now = datetime.now(timezone.utc)
    cutoff_30d = now - timedelta(days=30)

    recent_scans = 0
    quality_scores: List[float] = []
    quality_failures = 0
    overall_scores: List[int] = []
    retained_opt_ins = 0
    concern_totals: Dict[str, List[float]] = {k: [] for k in CONCERN_LABELS}

    # Build 7-day rolling daily scan counts (oldest -> today)
    day_buckets: List[Dict[str, object]] = []
    bucket_index: Dict[str, int] = {}
    for offset in range(6, -1, -1):
        d = (now - timedelta(days=offset)).date()
        iso_day = d.isoformat()
        bucket_index[iso_day] = len(day_buckets)
        day_buckets.append({"date": iso_day, "day": d.strftime("%a"), "scans": 0})

    for created_at, overall_score, visual_concerns, image_quality, image_retained in scans:
        if created_at:
            dt = created_at if created_at.tzinfo else created_at.replace(tzinfo=timezone.utc)
            if dt >= cutoff_30d:
                recent_scans += 1
            iso_day = dt.date().isoformat()
            if iso_day in bucket_index:
                day_buckets[bucket_index[iso_day]]["scans"] = int(day_buckets[bucket_index[iso_day]]["scans"]) + 1

        if overall_score is not None:
            overall_scores.append(int(overall_score))
        if isinstance(image_quality, dict):
            if "score" in image_quality:
                quality_scores.append(float(image_quality["score"]))
            if image_quality.get("passed") is False:
                quality_failures += 1
        if image_retained:
            retained_opt_ins += 1
        if isinstance(visual_concerns, dict):
            for k in CONCERN_LABELS:
                if k in visual_concerns and visual_concerns[k] is not None:
                    concern_totals[k].append(float(visual_concerns[k]))

    concern_averages = [
        {
            "key": k,
            "label": label,
            "avg": round(sum(concern_totals[k]) / len(concern_totals[k]), 1) if concern_totals[k] else 0.0,
        }
        for k, label in CONCERN_LABELS.items()
    ]
    concern_averages.sort(key=lambda item: item["avg"], reverse=True)

    products = db.query(Product).all()
    total_products = len(products)
    live_products = sum(1 for p in products if p.active)
    verified_products = sum(1 for p in products if p.verified)

    category_map: Dict[str, Dict[str, int]] = {}
    for p in products:
        entry = category_map.setdefault(p.category, {"category": p.category, "total": 0, "active": 0})
        entry["total"] += 1
        if p.active:
            entry["active"] += 1
    category_counts = sorted(category_map.values(), key=lambda c: (-c["total"], str(c["category"])))

    predictor = get_predictor(settings.MODEL_CHECKPOINT_PATH, settings.YOLO_CHECKPOINT_PATH)
    model_meta = predictor.metadata()

    return {
        "kpis": {
            "totalUsers": int(total_users),
            "activeUsers": int(active_users),
            "suspendedUsers": int(total_users - active_users),
            "totalScans": int(total_scans),
            "recentScans30d": int(recent_scans),
            "avgQualityScore": round(sum(quality_scores) / len(quality_scores), 1) if quality_scores else 0.0,
            "qualityFailRate": round((quality_failures / total_scans) * 100.0, 1) if total_scans else 0.0,
            "avgOverallBalance": round(sum(overall_scores) / len(overall_scores), 1) if overall_scores else 0.0,
            "retainedImageOptIns": int(retained_opt_ins),
            "liveProducts": int(live_products),
            "totalProducts": int(total_products),
            "verifiedProducts": int(verified_products),
        },
        "weeklyVolume": day_buckets,
        "concernAverages": concern_averages,
        "categoryCounts": category_counts,
        "modelStatus": model_meta,
        "privacyNotice": "Admin dashboard strictly exposes aggregate telemetry only. User facial images and private reports are excluded.",
    }


@router.get("/users")
def list_admin_users(
    search: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    counts = _scan_counts_by_user(db)
    users = (
        db.query(User)
        .options(joinedload(User.profile))
        .order_by(User.created_at.desc())
        .all()
    )
    items = [_serialize_admin_user(u, counts.get(u.id, 0)) for u in users]
    if search:
        q = search.strip().lower()
        items = [u for u in items if q in f"{u['name']} {u['email']} {u['role']}".lower()]
    return {"users": items}


@router.put("/users/{user_id}")
def update_admin_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).options(joinedload(User.profile)).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == admin.id:
        if payload.status == "suspended" or (payload.role is not None and payload.role != "admin"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot suspend or demote your own active admin account.",
            )
    if payload.status is not None:
        target.status = payload.status
    if payload.role is not None:
        target.role = payload.role
    db.commit()
    db.refresh(target)
    scan_count = db.query(func.count(SkinAnalysis.id)).filter(SkinAnalysis.user_id == target.id).scalar() or 0
    return {"user": _serialize_admin_user(target, scan_count)}


@router.get("/products")
def list_admin_products(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seed_verified_products_if_empty(db)
    rows = db.query(Product).order_by(Product.created_at.desc()).all()
    items = [serialize_product(p) for p in rows]
    if category and category != "all":
        items = [p for p in items if p["category"] == category]
    if search:
        q = search.strip().lower()
        items = [
            p
            for p in items
            if q in f"{p['name']} {p['brand']} {p['category']} {' '.join(p['ingredients'])}".lower()
        ]
    return {"products": items}


@router.post("/products", status_code=status.HTTP_201_CREATED)
def create_admin_product(
    payload: AdminProductCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prod_id = (payload.id or "").strip() or f"prod-{uuid.uuid4().hex[:10]}"
    if db.query(Product).filter(Product.id == prod_id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A product with that ID already exists.")

    product = Product(
        id=prod_id,
        name=payload.name.strip(),
        brand=payload.brand.strip(),
        category=payload.category,
        image_url=payload.imageUrl,
        tone=payload.tone.strip() or "#efe6d8",
        size=payload.size.strip() or "50 ml",
        rating=4.5,
        reviews=0,
        texture=payload.texture.strip() or "Lotion",
        description=payload.description.strip(),
        usage_instructions=payload.usageInstructions.strip(),
        ingredients=[i.strip().lower() for i in payload.ingredients if i.strip()],
        incompatibilities=[i.strip().lower() for i in payload.incompatibilities if i.strip()],
        target_concerns=[c.strip() for c in payload.targets if c.strip()],
        suitable_skin_types=[s.strip().lower() for s in payload.skinTypes if s.strip()],
        fragrance_free=payload.fragranceFree,
        vegan=payload.vegan,
        price=float(payload.price),
        source_url=payload.sourceUrl,
        verified=payload.verified,
        active=payload.active,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return {"product": serialize_product(product)}


@router.put("/products/{product_id}")
def update_admin_product(
    product_id: str,
    payload: AdminProductUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.brand is not None:
        product.brand = payload.brand.strip()
    if payload.category is not None:
        product.category = payload.category
    if payload.tone is not None:
        product.tone = payload.tone.strip() or "#efe6d8"
    if payload.size is not None:
        product.size = payload.size.strip() or "50 ml"
    if payload.price is not None:
        product.price = float(payload.price)
    if payload.texture is not None:
        product.texture = payload.texture.strip()
    if payload.description is not None:
        product.description = payload.description.strip()
    if payload.usageInstructions is not None:
        product.usage_instructions = payload.usageInstructions.strip()
    if payload.ingredients is not None:
        product.ingredients = [i.strip().lower() for i in payload.ingredients if i.strip()]
    if payload.incompatibilities is not None:
        product.incompatibilities = [i.strip().lower() for i in payload.incompatibilities if i.strip()]
    if payload.targets is not None:
        product.target_concerns = [c.strip() for c in payload.targets if c.strip()]
    if payload.skinTypes is not None:
        product.suitable_skin_types = [s.strip().lower() for s in payload.skinTypes if s.strip()]
    if payload.fragranceFree is not None:
        product.fragrance_free = payload.fragranceFree
    if payload.vegan is not None:
        product.vegan = payload.vegan
    if payload.sourceUrl is not None:
        product.source_url = payload.sourceUrl
    if payload.imageUrl is not None:
        product.image_url = payload.imageUrl
    if payload.verified is not None:
        product.verified = payload.verified
    if payload.active is not None:
        product.active = payload.active

    db.commit()
    db.refresh(product)
    return {"product": serialize_product(product)}


@router.delete("/products/{product_id}")
def delete_admin_product(
    product_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    db.delete(product)
    db.commit()
    return {"deleted": True, "productId": product_id}
