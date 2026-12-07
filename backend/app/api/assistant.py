from __future__ import annotations

import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.entities import User
from app.services.recommendation_service import load_ingredients_catalog

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

MEDICAL_KEYWORDS = (
    "diagnose",
    "diagnosis",
    "prescribe",
    "prescription",
    "melanoma",
    "carcinoma",
    "cancer",
    "biopsy",
    "infection",
    "antibiotic",
    "isotretinoin",
    "accutane",
    "steroid",
    "eczema",
    "psoriasis",
    "rosacea",
)


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=2, max_length=1000)


def _local_educational_answer(question: str) -> str:
    q = question.lower()
    if any(k in q for k in MEDICAL_KEYWORDS):
        return (
            "DermaScan AI cannot diagnose dermatological conditions, evaluate suspicious moles or lesions, "
            "or prescribe medications. Please consult a board-certified dermatologist or qualified healthcare professional."
        )

    ings = load_ingredients_catalog()
    matched = [i for i in ings if i["name"].lower() in q or i["id"].lower() in q or (i.get("aka") and i["aka"].lower() in q)]
    if matched:
        parts = []
        for item in matched[:2]:
            avoid = f" Avoid layering directly in the same step with: {', '.join(item['avoidWith'])}." if item.get("avoidWith") else ""
            caution = f" Caution: {item['caution']}" if item.get("caution") else ""
            parts.append(
                f"{item['name']} ({item['type']}, {item['bestTime']}): {item['description']} "
                f"Irritation risk: {item['irritation']}. Comedogenic rating: {item['comedogenic']}/5.{avoid}{caution}"
            )
        return " ".join(parts)

    if "remed" in q or "natural" in q or "kitchen" in q or "diy" in q or "home care" in q:
        return (
            "Gentle household soothing options depend on your skin concerns and allergies: cooled unflavored green tea compresses "
            "and colloidal oatmeal pastes help calm visible redness; chilled cucumber slices cool under-eye appearance; strained rice water "
            "or clear inner aloe gel can comfort uneven tone and dryness. Always patch-test for 24 hours on your inner forearm first, "
            "and avoid raw lemon juice, baking soda, or undiluted apple cider vinegar which can irritate the skin barrier."
        )

    if "sunscreen" in q or "spf" in q:
        return (
            "Broad-spectrum SPF 30 or higher protects against both UVA (pigment/photo-aging) and UVB rays. "
            "Apply roughly two finger-lengths for face and neck each morning, and reapply every 2 hours when outdoors."
        )

    if "routine" in q or "order" in q or "layer" in q:
        return (
            "A straightforward skincare routine follows thinnest-to-thickest order: "
            "AM: Gentle cleanser -> optional daytime serum (e.g., niacinamide or vitamin C) -> moisturizer -> broad-spectrum SPF 30+. "
            "PM: Gentle cleanser -> targeted treatment (introduce retinol or AHA/BHA 2-3 nights/week, not together) -> barrier moisturizer. "
            "Always patch-test new products for 48 hours."
        )

    return (
        "Ask about a specific active ingredient (such as Niacinamide, Salicylic Acid, Retinol, Azelaic Acid, Hyaluronic Acid, Ceramides, or Zinc Oxide), "
        "ingredient combinations, sunscreen usage, or basic AM/PM routine ordering. Note: external LLM chat is not configured, so answers draw from the local ingredient knowledge base."
    )


@router.post("/ask")
@limiter.limit("30/minute")
def ask_skincare_assistant(
    request: Request,
    payload: AssistantQuestion,
    user: User = Depends(get_current_user),
):
    q = payload.question.strip()
    if any(k in q.lower() for k in MEDICAL_KEYWORDS):
        return {
            "answer": _local_educational_answer(q),
            "llmConfigured": bool(settings.LLM_API_KEY),
            "mode": "safety_guardrail",
        }

    if settings.LLM_API_KEY:
        try:
            resp = httpx.post(
                f"{settings.LLM_API_BASE_URL.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.LLM_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.LLM_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are the DermaScan AI cosmetic skincare educator. Answer questions strictly about "
                                "skincare ingredients, product layering, routine order, and sunscreen use. "
                                "Never diagnose medical conditions, prescribe medication, or replace a dermatologist. "
                                "Keep responses concise, evidence-based, and encourage patch testing."
                            ),
                        },
                        {"role": "user", "content": q},
                    ],
                    "max_tokens": 350,
                    "temperature": 0.3,
                },
                timeout=15.0,
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            return {"answer": content, "llmConfigured": True, "mode": "llm_api"}
        except Exception:
            pass

    return {
        "answer": _local_educational_answer(q),
        "llmConfigured": bool(settings.LLM_API_KEY),
        "mode": "local_reference_only",
    }
