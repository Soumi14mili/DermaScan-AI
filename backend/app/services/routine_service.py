from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.services.recommendation_service import load_ingredients_catalog

PATCH_TEST_GUIDANCE = (
    "Patch-test new active products on a small area along your inner forearm or behind the ear "
    "for 48 hours before full-face application. Introduce one active ingredient at a time, "
    "wait 1-2 weeks before adding another, and discontinue use if stinging, persistent redness, "
    "or peeling occurs."
)


def _pick_step_product(
    eligible_recs: List[Dict[str, Any]],
    categories: List[str],
    avoid_ingredients: Optional[List[str]] = None,
    prefer_ingredients: Optional[List[str]] = None,
) -> Optional[Dict[str, Any]]:
    avoid = set(avoid_ingredients or [])
    pool = [
        r
        for r in eligible_recs
        if r["product"]["category"] in categories
        and not any(i in avoid for i in r["product"]["ingredients"])
    ]
    if not pool:
        return None
    if prefer_ingredients:
        pref = set(prefer_ingredients)
        preferred = [r for r in pool if any(i in pref for i in r["product"]["ingredients"])]
        if preferred:
            return preferred[0]
    return pool[0]


def generate_routine_plan(
    recs: List[Dict[str, Any]],
    concerns: Dict[str, int],
    sensitivity: str = "low",
) -> Dict[str, Any]:
    eligible = [r for r in recs if not r.get("excluded")]

    am_cleanser = _pick_step_product(eligible, ["cleanser"])
    am_serum = _pick_step_product(eligible, ["serum"], avoid_ingredients=["retinol", "glycolic", "salicylic"])
    am_eye = _pick_step_product(eligible, ["eye"]) if concerns.get("darkCircles", 0) >= 35 else None
    am_moist = _pick_step_product(eligible, ["moisturizer"])
    am_spf = _pick_step_product(eligible, ["sunscreen"])

    # Keep evening treatment and serum gentle and conflict-free
    pm_treatment = _pick_step_product(eligible, ["treatment", "exfoliant"])
    pm_treat_ings = set(pm_treatment["product"]["ingredients"]) if pm_treatment else set()

    ing_map = {item["id"]: item for item in load_ingredients_catalog()}
    avoid_for_pm_serum = {"vitamin-c"}
    for ing_id in pm_treat_ings:
        avoid_for_pm_serum.update(ing_map.get(ing_id, {}).get("avoidWith", []))

    pm_serum = _pick_step_product(
        [r for r in eligible if not am_serum or r["product"]["id"] != am_serum["product"]["id"]],
        ["serum"],
        avoid_ingredients=list(avoid_for_pm_serum),
    ) or _pick_step_product(eligible, ["serum"], avoid_ingredients=list(avoid_for_pm_serum))

    am_steps: List[Dict[str, Any]] = [
        {
            "id": "am-cleanse",
            "title": "Gentle cleanse",
            "category": "cleanser",
            "product": am_cleanser["product"] if am_cleanser else None,
            "match": am_cleanser["match"] if am_cleanser else None,
            "purpose": "Remove overnight surface oil without stripping barrier lipids.",
            "instruction": am_cleanser["product"]["usageInstructions"]
            if am_cleanser
            else "Use a gentle pH-balanced, fragrance-free cleanser with lukewarm water.",
            "frequency": "Daily (AM)",
            "safetyNote": "Avoid hot water and harsh physical scrubs.",
            "minutes": 1,
        },
        {
            "id": "am-serum",
            "title": "Daytime treatment serum",
            "category": "serum",
            "product": am_serum["product"] if am_serum else None,
            "match": am_serum["match"] if am_serum else None,
            "purpose": "Support targeted brightness, pore refinement, or barrier hydration.",
            "instruction": am_serum["product"]["usageInstructions"]
            if am_serum
            else "Optional: apply a mild niacinamide or hyaluronic serum to slightly damp skin.",
            "frequency": "Daily (AM)",
            "safetyNote": "Skip if skin feels irritated; keep routine simple while building tolerance.",
            "minutes": 1,
        },
    ]

    if am_eye:
        am_steps.append(
            {
                "id": "am-eye",
                "title": "Under-eye care",
                "category": "eye",
                "product": am_eye["product"],
                "match": am_eye["match"],
                "purpose": "Refresh visible periorbital puffiness and under-eye tone.",
                "instruction": am_eye["product"]["usageInstructions"],
                "frequency": "Daily (AM)",
                "safetyNote": "Tap lightly along the orbital bone; avoid direct contact with eyes.",
                "minutes": 1,
            }
        )

    am_steps.extend(
        [
            {
                "id": "am-moist",
                "title": "Moisturize",
                "category": "moisturizer",
                "product": am_moist["product"] if am_moist else None,
                "match": am_moist["match"] if am_moist else None,
                "purpose": "Seal in hydration and support the outer stratum corneum barrier.",
                "instruction": am_moist["product"]["usageInstructions"]
                if am_moist
                else "Apply a ceramide- and glycerin-rich fragrance-free moisturizer evenly.",
                "frequency": "Daily (AM)",
                "safetyNote": "Can be skipped only if your sunscreen provides sufficient daytime moisture.",
                "minutes": 1,
            },
            {
                "id": "am-spf",
                "title": "Broad-spectrum SPF 30+",
                "category": "sunscreen",
                "product": am_spf["product"] if am_spf else None,
                "match": am_spf["match"] if am_spf else None,
                "purpose": "Protect skin from UV-induced redness, uneven pigmentation, and photo-damage.",
                "instruction": am_spf["product"]["usageInstructions"]
                if am_spf
                else "Apply two finger-lengths of broad-spectrum SPF 30+ every morning.",
                "frequency": "Daily (AM) · Reapply every 2 hours outdoors",
                "safetyNote": "Essential whenever using retinoids or exfoliating acids.",
                "minutes": 1,
            },
        ]
    )

    treat_freq = "2 nights/week initially, gradually increasing as tolerated" if sensitivity != "low" else "2-3 nights/week initially; alternate with recovery nights"
    pm_steps: List[Dict[str, Any]] = [
        {
            "id": "pm-cleanse",
            "title": "Evening cleanse",
            "category": "cleanser",
            "product": am_cleanser["product"] if am_cleanser else None,
            "match": am_cleanser["match"] if am_cleanser else None,
            "purpose": "Remove daily sunscreen, sebum, and surface debris gently.",
            "instruction": am_cleanser["product"]["usageInstructions"]
            if am_cleanser
            else "Wash gently for 30-45 seconds and pat dry.",
            "frequency": "Daily (PM)",
            "safetyNote": "Pat dry rather than rubbing with a towel.",
            "minutes": 2,
        },
        {
            "id": "pm-treat",
            "title": "Targeted evening treatment",
            "category": pm_treatment["product"]["category"] if pm_treatment else "treatment",
            "product": pm_treatment["product"] if pm_treatment else None,
            "match": pm_treatment["match"] if pm_treatment else None,
            "purpose": "Address primary visible concerns while minimizing daytime UV sensitivity.",
            "instruction": pm_treatment["product"]["usageInstructions"]
            if pm_treatment
            else "Keep evening treatment gentle—azelaic acid or niacinamide are low-irritation options.",
            "frequency": treat_freq,
            "safetyNote": "Never combine retinol with AHAs/BHAs on the same night; introduce slowly.",
            "minutes": 1,
        },
    ]

    if pm_serum:
        pm_steps.append(
            {
                "id": "pm-serum",
                "title": "Hydrating serum",
                "category": "serum",
                "product": pm_serum["product"],
                "match": pm_serum["match"],
                "purpose": "Replenish humectant moisture and buffer active steps.",
                "instruction": pm_serum["product"]["usageInstructions"],
                "frequency": "Daily (PM)",
                "safetyNote": "Layer over or under treatment if extra comfort is needed.",
                "minutes": 1,
            }
        )

    pm_steps.append(
        {
            "id": "pm-moist",
            "title": "Barrier moisturizer",
            "category": "moisturizer",
            "product": am_moist["product"] if am_moist else None,
            "match": am_moist["match"] if am_moist else None,
            "purpose": "Lock in moisture overnight and minimize active-induced dryness.",
            "instruction": am_moist["product"]["usageInstructions"]
            if am_moist
            else "Finish with a soothing ceramide moisturizer.",
            "frequency": "Daily (PM)",
            "safetyNote": "Use a 'moisture sandwich' around potent actives if redness occurs.",
            "minutes": 1,
        }
    )

    all_ings = set()
    for step in am_steps + pm_steps:
        if step["product"]:
            all_ings.update(step["product"]["ingredients"])

    conflicts_separated: List[str] = []
    for ing_id in sorted(all_ings):
        for conflict in ing_map.get(ing_id, {}).get("avoidWith", []):
            if conflict in all_ings:
                pair = sorted([ing_map[ing_id]["name"], ing_map.get(conflict, {}).get("name", conflict)])
                label = f"{pair[0]} + {pair[1]}"
                if label not in conflicts_separated:
                    conflicts_separated.append(label)

    return {
        "am": am_steps,
        "pm": pm_steps,
        "weekly": [],
        "conflictsSeparated": conflicts_separated,
        "patchTestGuidance": PATCH_TEST_GUIDANCE,
    }
