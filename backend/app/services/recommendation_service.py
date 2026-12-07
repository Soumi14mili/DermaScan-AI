from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import BASE_DIR
from app.models.entities import Product, SkinProfile, User

DATA_DIR = BASE_DIR / "app" / "data"

CONCERN_LABELS: Dict[str, str] = {
    "acne": "Acne-like spots",
    "pigmentation": "Pigmentation & dark spots",
    "pores": "Visible pores",
    "redness": "Visible redness",
    "texture": "Uneven texture",
    "dryness": "Dryness indicators",
    "darkCircles": "Under-eye darkness",
}

ALLERGEN_ALIASES: Dict[str, List[str]] = {
    "salicylic": ["salicylic", "salicylic acid", "bha", "beta hydroxy"],
    "retinol": ["retinol", "retinoid", "vitamin a", "retinal"],
    "glycolic": ["glycolic", "glycolic acid", "aha", "alpha hydroxy"],
    "vitamin-c": ["vitamin c", "vitamin-c", "ascorbic", "l-ascorbic"],
    "niacinamide": ["niacinamide", "vitamin b3"],
    "azelaic": ["azelaic", "azelaic acid"],
    "zinc-oxide": ["zinc oxide", "zinc-oxide", "zinc"],
    "caffeine": ["caffeine"],
    "ceramides": ["ceramide", "ceramides"],
    "hyaluronic": ["hyaluronic", "hyaluronic acid", "sodium hyaluronate"],
    "panthenol": ["panthenol", "b5", "pro-vitamin b5"],
    "squalane": ["squalane"],
    "tranexamic": ["tranexamic", "tranexamic acid"],
    "glycerin": ["glycerin"],
    "centella": ["centella", "cica", "madecassoside"],
    "peptides": ["peptide", "peptides", "matrixyl"],
}


INDIAN_BRANDS = {
    "minimalist",
    "re'equil",
    "the derma co",
    "plum goodness",
    "dot & key",
}

REMEDY_DISCLAIMER = (
    "Home remedies offer gentle cosmetic soothing alternatives only and cannot treat skin diseases. "
    "Patch-test on the inner forearm for 24 hours first, and avoid lemon juice, baking soda, or undiluted vinegar."
)


@lru_cache(maxsize=1)
def load_ingredients_catalog() -> List[Dict[str, Any]]:
    raw = (DATA_DIR / "ingredients.json").read_text(encoding="utf-8")
    return json.loads(raw)


@lru_cache(maxsize=1)
def load_home_remedies_catalog() -> List[Dict[str, Any]]:
    raw = (DATA_DIR / "home_remedies.json").read_text(encoding="utf-8")
    return json.loads(raw)


@lru_cache(maxsize=1)
def load_verified_products_seed() -> List[Dict[str, Any]]:
    raw = (DATA_DIR / "verified_products.json").read_text(encoding="utf-8")
    return json.loads(raw)


@lru_cache(maxsize=1)
def _seed_meta_by_id() -> Dict[str, Dict[str, Any]]:
    return {item["id"]: item for item in load_verified_products_seed()}


def _product_from_seed(item: Dict[str, Any]) -> Product:
    return Product(
        id=item["id"],
        name=item["name"],
        brand=item["brand"],
        category=item["category"],
        tone=item.get("tone", "#efe6d8"),
        size=item.get("size", "50 ml"),
        rating=float(item.get("rating", 4.5)),
        reviews=int(item.get("reviews", 0)),
        texture=item.get("texture", "Lotion"),
        description=item.get("description", ""),
        usage_instructions=item.get("usageInstructions", ""),
        ingredients=list(item.get("ingredients", [])),
        incompatibilities=list(item.get("incompatibilities", [])),
        target_concerns=list(item.get("target_concerns", [])),
        suitable_skin_types=list(item.get("suitable_skin_types", [])),
        fragrance_free=bool(item.get("fragrance_free", True)),
        vegan=bool(item.get("vegan", False)),
        price=float(item["price"]),
        source_url=item["source_url"],
        verified=True,
        active=True,
    )


def seed_verified_products_if_empty(db: Session) -> int:
    """Populate database with curated real verified products on fresh setup."""
    existing = db.query(Product).count()
    if existing > 0:
        return 0
    rows = load_verified_products_seed()
    for item in rows:
        db.add(_product_from_seed(item))
    db.commit()
    return len(rows)


def sync_verified_products_seed(db: Session) -> int:
    """Insert newly curated seed products (such as verified Indian brands) missing from existing DBs."""
    existing_ids = {row[0] for row in db.query(Product.id).all()}
    added = 0
    for item in load_verified_products_seed():
        if item["id"] not in existing_ids:
            db.add(_product_from_seed(item))
            added += 1
    if added > 0:
        db.commit()
    return added


def serialize_product(p: Product) -> Dict[str, Any]:
    seed_meta = _seed_meta_by_id().get(p.id, {})
    is_india = seed_meta.get("origin") == "india" or (p.brand or "").strip().lower() in INDIAN_BRANDS
    price_inr = seed_meta.get("price_inr")
    if price_inr is None and is_india:
        price_inr = int(round(float(p.price) * 85))
    return {
        "id": p.id,
        "name": p.name,
        "brand": p.brand,
        "category": p.category,
        "imageUrl": p.image_url,
        "tone": p.tone,
        "size": p.size,
        "rating": p.rating,
        "reviews": p.reviews,
        "targets": list(p.target_concerns or []),
        "skinTypes": list(p.suitable_skin_types or []),
        "ingredients": list(p.ingredients or []),
        "incompatibilities": list(p.incompatibilities or []),
        "fragranceFree": bool(p.fragrance_free),
        "vegan": bool(p.vegan),
        "price": float(p.price),
        "priceInr": int(price_inr) if price_inr is not None else None,
        "origin": "india" if is_india else "global",
        "texture": p.texture,
        "description": p.description,
        "usageInstructions": p.usage_instructions,
        "sourceUrl": p.source_url,
        "verified": bool(p.verified),
        "active": bool(p.active),
    }


def _matches_allergen(product: Product, allergies: List[str]) -> Optional[str]:
    if not allergies:
        return None
    ing_list = [str(i).lower() for i in (product.ingredients or [])]
    text_blob = f"{product.name} {product.description}".lower()
    for raw_term in allergies:
        term = raw_term.strip().lower()
        if not term:
            continue
        if "fragrance" in term or "parfum" in term:
            if not product.fragrance_free:
                return raw_term
        for ing_id in ing_list:
            aliases = ALLERGEN_ALIASES.get(ing_id, [ing_id])
            if term in ing_id or any(term in al or al in term for al in aliases):
                return raw_term
        if term in text_blob:
            return raw_term
    return None


def _budget_limit(budget: str) -> Optional[float]:
    if budget == "low":
        return 25.0
    if budget == "mid":
        return 55.0
    return None


def _sensitivity_conflict(product: Product, sensitivity: str) -> Optional[str]:
    if sensitivity != "high":
        return None
    high_ir_actives = {"retinol", "glycolic"}
    matched = [i for i in (product.ingredients or []) if i in high_ir_actives]
    if matched:
        return f"Contains {', '.join(matched)} — high irritation risk for high sensitivity"
    return None


def score_and_filter_products(
    products: List[Product],
    concerns: Dict[str, int],
    profile: Optional[SkinProfile],
    include_excluded: bool = True,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    skin_type = profile.selected_skin_type if profile else "normal"
    sensitivity = profile.sensitivity if profile else "low"
    allergies = list(profile.allergies or []) if profile else []
    budget = profile.budget if profile else "mid"
    fragrance_free = bool(profile.fragrance_free) if profile else False
    vegan = bool(profile.vegan) if profile else False
    goals = list(profile.skincare_goals or []) if profile else []

    max_price = _budget_limit(budget)
    scored: List[Dict[str, Any]] = []

    for prod in products:
        if not prod.active:
            continue

        excluded_reason: Optional[str] = None
        allergen_hit = _matches_allergen(prod, allergies)
        if allergen_hit:
            excluded_reason = f"Contains reported allergen: {allergen_hit}"
        elif fragrance_free and not prod.fragrance_free:
            excluded_reason = "Contains fragrance"
        elif vegan and not prod.vegan:
            excluded_reason = "Not vegan"
        elif max_price is not None and prod.price > max_price:
            excluded_reason = f"Exceeds budget (${prod.price:.2f} > ${max_price:.0f})"
        else:
            sens_msg = _sensitivity_conflict(prod, sensitivity)
            if sens_msg:
                excluded_reason = sens_msg

        if excluded_reason and not include_excluded:
            continue

        targets = list(prod.target_concerns or [])
        ranked_vals = sorted([concerns.get(t, 0) for t in targets], reverse=True)
        if ranked_vals:
            top_v = ranked_vals[0]
            rest = ranked_vals[1:]
            avg_rest = (sum(rest) / len(rest)) if rest else top_v
            concern_fit = (top_v * 0.6 + avg_rest * 0.4) / 100.0
        else:
            concern_fit = 0.2

        suitable_types = list(prod.suitable_skin_types or [])
        skin_fit = 1.0 if skin_type in suitable_types else 0.35
        goal_bonus = 6 if any(g in targets for g in goals) else 0

        raw_match = int(round(min(99, 32 + concern_fit * 52 + skin_fit * 13 + goal_bonus)))
        reasons: List[str] = []
        matched_concerns = sorted([t for t in targets if concerns.get(t, 0) >= 25], key=lambda k: concerns.get(k, 0), reverse=True)
        if matched_concerns:
            names = [CONCERN_LABELS.get(c, c).lower() for c in matched_concerns[:2]]
            reasons.append(f"Targets {' & '.join(names)}")
        if skin_type in suitable_types:
            reasons.append(f"Formulated for {skin_type} skin")
        if any(g in targets for g in goals):
            reasons.append("Aligned with your skincare goals")
        if prod.fragrance_free:
            reasons.append("Fragrance-free")
        if not reasons:
            reasons.append("Foundational barrier support")

        scored.append(
            {
                "product": serialize_product(prod),
                "match": min(raw_match, 35) if excluded_reason else raw_match,
                "reasons": reasons,
                "excluded": excluded_reason,
            }
        )

    scored.sort(key=lambda x: (1 if x["excluded"] else 0, -x["match"], x["product"]["price"]))

    # Always prepare transparent ingredient-level fallbacks free of reported allergens
    fallbacks = build_ingredient_fallbacks(concerns, allergies, sensitivity)
    return scored, fallbacks


def build_ingredient_fallbacks(
    concerns: Dict[str, int],
    allergies: List[str],
    sensitivity: str,
) -> List[Dict[str, Any]]:
    ing_catalog = load_ingredients_catalog()
    sorted_concerns = [k for k, _ in sorted(concerns.items(), key=lambda kv: kv[1], reverse=True) if concerns.get(k, 0) >= 20]
    if not sorted_concerns:
        sorted_concerns = ["dryness", "pigmentation"]

    allergy_lower = [a.strip().lower() for a in allergies if a.strip()]
    out: List[Dict[str, Any]] = []
    for ing in ing_catalog:
        ing_id = ing["id"].lower()
        aliases = ALLERGEN_ALIASES.get(ing_id, [ing_id, ing["name"].lower()])
        if any(a in ing_id or any(a in al or al in a for al in aliases) for a in allergy_lower):
            continue
        if sensitivity == "high" and ing.get("irritation") == "high":
            continue
        overlap = [t for t in ing.get("targets", []) if t in sorted_concerns]
        if not overlap:
            continue
        out.append(
            {
                "ingredientId": ing["id"],
                "name": ing["name"],
                "targets": overlap,
                "reason": f"{ing['name']} ({ing['type']}) — {ing['benefits'][0].lower()} ({ing['bestTime']}).",
            }
        )
    return out[:6]


def build_home_remedies(
    concerns: Dict[str, int],
    allergies: List[str],
    sensitivity: str,
) -> List[Dict[str, Any]]:
    """Recommend gentle, patch-test-first cosmetic home alternatives aligned to concerns and allergen/sensitivity limits."""
    catalog = load_home_remedies_catalog()
    sorted_concerns = [
        k for k, _ in sorted(concerns.items(), key=lambda kv: kv[1], reverse=True) if concerns.get(k, 0) >= 20
    ]
    if not sorted_concerns:
        sorted_concerns = [k for k, _ in sorted(concerns.items(), key=lambda kv: kv[1], reverse=True)[:3]]

    allergy_lower = [a.strip().lower() for a in allergies if a.strip()]
    matched: List[Tuple[int, Dict[str, Any]]] = []

    for rem in catalog:
        tags = [str(t).lower() for t in rem.get("allergenTags", [])]
        ing_blob = " ".join(str(i).lower() for i in rem.get("ingredients", []))
        if any(a in tags or any(a in tag or tag in a for tag in tags) or a in ing_blob for a in allergy_lower):
            continue
        if sensitivity == "high" and rem.get("sensitivitySafe") != "high":
            continue

        overlap = [t for t in rem.get("targets", []) if t in sorted_concerns]
        if not overlap:
            continue
        top_score = max(int(concerns.get(c, 0)) for c in overlap)
        matched.append(
            (
                top_score,
                {
                    "id": rem["id"],
                    "title": rem["title"],
                    "targets": rem["targets"],
                    "matchedConcerns": overlap,
                    "ingredients": rem["ingredients"],
                    "sensitivitySafe": rem["sensitivitySafe"],
                    "preparation": rem["preparation"],
                    "application": rem["application"],
                    "frequency": rem["frequency"],
                    "avoidWarning": rem["avoidWarning"],
                },
            )
        )

    matched.sort(key=lambda pair: -pair[0])
    return [item for _, item in matched[:6]]


def derive_effective_concerns(user: User, latest_concerns: Optional[Dict[str, int]] = None) -> Dict[str, int]:
    if latest_concerns:
        return latest_concerns
    goals = set(user.profile.skincare_goals or []) if user.profile else set()
    return {
        k: (55 if k in goals else 22)
        for k in CONCERN_LABELS.keys()
    }
