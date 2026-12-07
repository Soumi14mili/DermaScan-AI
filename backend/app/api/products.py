from __future__ import annotations

import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user, get_optional_user
from app.database.session import get_db
from app.models.entities import Product, SkinAnalysis, User
from app.services.recommendation_service import (
    derive_effective_concerns,
    load_ingredients_catalog,
    score_and_filter_products,
    seed_verified_products_if_empty,
    serialize_product,
)

router = APIRouter(tags=["products & ingredients"])


class CompareRequest(BaseModel):
    productIds: List[str] = Field(min_length=1, max_length=4)


def _parse_size_amount(size_str: str) -> float:
    m = re.search(r"(\d+(?:\.\d+)?)", size_str or "")
    return float(m.group(1)) if m else 0.0


@router.get("/api/products")
def list_products(
    category: Optional[str] = Query(default=None),
    origin: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    fragrance_free: Optional[bool] = Query(default=None),
    vegan: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
):
    seed_verified_products_if_empty(db)
    rows = db.query(Product).filter(Product.active == True).order_by(Product.rating.desc()).all()  # noqa: E712
    items = [serialize_product(p) for p in rows]

    if category and category != "all":
        items = [p for p in items if p["category"] == category]
    if origin and origin != "all":
        orig = origin.strip().lower()
        items = [p for p in items if p.get("origin") == orig]
    if fragrance_free is True:
        items = [p for p in items if p["fragranceFree"]]
    if vegan is True:
        items = [p for p in items if p["vegan"]]
    if search:
        q = search.strip().lower()
        items = [
            p
            for p in items
            if q in f"{p['name']} {p['brand']} {' '.join(p['ingredients'])} {p['description']}".lower()
        ]
    return {"products": items}


@router.get("/api/products/{product_id}")
def get_product_detail(product_id: str, db: Session = Depends(get_db)):
    seed_verified_products_if_empty(db)
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    ing_map = {item["id"]: item for item in load_ingredients_catalog()}
    ingredient_details = [ing_map[i] for i in (prod.ingredients or []) if i in ing_map]
    return {
        "product": serialize_product(prod),
        "ingredientDetails": ingredient_details,
    }


@router.post("/api/products/compare")
def compare_products(
    payload: CompareRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    seed_verified_products_if_empty(db)
    prods = db.query(Product).filter(Product.id.in_(payload.productIds)).all()
    by_id = {p.id: p for p in prods}
    ordered = [by_id[pid] for pid in payload.productIds if pid in by_id]
    if not ordered:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No matching products found.")

    latest_scan = None
    if user:
        latest_scan = (
            db.query(SkinAnalysis)
            .filter(SkinAnalysis.user_id == user.id)
            .order_by(SkinAnalysis.created_at.desc())
            .first()
        )
    concerns = (
        derive_effective_concerns(user, latest_scan.visual_concerns if latest_scan else None)
        if user
        else {"acne": 30, "pigmentation": 35, "pores": 35, "redness": 25, "texture": 30, "dryness": 30, "darkCircles": 25}
    )
    scored, _ = score_and_filter_products(
        ordered,
        concerns,
        user.profile if user else None,
        include_excluded=True,
    )
    score_map = {s["product"]["id"]: s for s in scored}
    ing_map = {item["id"]: item for item in load_ingredients_catalog()}

    comparison = []
    for p in ordered:
        s = score_map.get(p.id)
        amt = _parse_size_amount(p.size)
        ppm = round(float(p.price) / amt, 2) if amt > 0 else None
        irritants = [
            ing_map[i]["name"]
            for i in (p.ingredients or [])
            if i in ing_map and ing_map[i].get("irritation") in ("medium", "high")
        ]
        if not p.fragrance_free:
            irritants.append("Added fragrance")
        comparison.append(
            {
                "product": serialize_product(p),
                "match": s["match"] if s else 50,
                "excluded": s["excluded"] if s else None,
                "pricePerUnit": ppm,
                "potentialIrritants": irritants,
                "ingredientNames": [ing_map[i]["name"] if i in ing_map else i for i in (p.ingredients or [])],
            }
        )
    return {"items": comparison}


@router.get("/api/ingredients")
def list_ingredients():
    return {"ingredients": load_ingredients_catalog()}
