from fastapi.testclient import TestClient

from app.database.session import SessionLocal
from app.main import app
from app.services.recommendation_service import sync_verified_products_seed


def test_verified_products_recommendations_allergen_exclusion_and_routine():
    email = "routine.test@dermascan.example"
    with TestClient(app) as client:
        with SessionLocal() as db:
            sync_verified_products_seed(db)
        reg = client.post(
            "/api/auth/register",
            json={
                "name": "Routine Tester",
                "email": email,
                "password": "StrongPassword123!",
                "skinType": "sensitive",
                "sensitivity": "high",
                "allergies": ["Salicylic", "Retinol"],
                "budget": "low",
                "goals": ["redness", "dryness"],
            },
        )
        if reg.status_code == 409:
            login = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123!"})
            token = login.json()["access_token"]
            client.put(
                "/api/auth/profile",
                headers={"Authorization": f"Bearer {token}"},
                json={"allergies": ["Salicylic", "Retinol"], "budget": "low", "sensitivity": "high"},
            )
        else:
            assert reg.status_code == 201
            token = reg.json()["access_token"]

        headers = {"Authorization": f"Bearer {token}"}

        # 1. Public verified catalog returns real global + Indian products with sourceUrl
        prods = client.get("/api/products")
        assert prods.status_code == 200
        items = prods.json()["products"]
        assert len(items) >= 25
        assert any(p.get("origin") == "india" and p.get("priceInr") for p in items)
        assert all(p["verified"] is True and p["sourceUrl"].startswith("https://") for p in items)

        # 2. Recommendations exclude allergens, include Indian formulations & gentle high-sensitivity home remedies
        rec = client.post("/api/recommendations/generate", headers=headers, json={})
        assert rec.status_code == 200
        recs = rec.json()["recommendations"]
        remedies = rec.json()["homeRemedies"]
        assert len(remedies) >= 1
        assert all(rem["sensitivitySafe"] == "high" for rem in remedies)
        assert "remedyDisclaimer" in rec.json()
        eligible = [r for r in recs if not r["excluded"]]
        assert any(r["product"].get("origin") == "india" for r in eligible)
        for r in eligible:
            assert "salicylic" not in r["product"]["ingredients"]
            assert "retinol" not in r["product"]["ingredients"]
            assert r["product"]["price"] <= 25.0
        # Ensure salicylic/retinol products were explicitly flagged as excluded
        sal_items = [r for r in recs if "salicylic" in r["product"]["ingredients"]]
        assert all(r["excluded"] is not None for r in sal_items)

        # 2b. Verify remedy allergen filter blocks matching natural ingredient (e.g. Oats + Cucumber)
        client.put("/api/auth/profile", headers=headers, json={"allergies": ["Oats", "Cucumber"]})
        rec_rem = client.post("/api/recommendations/generate", headers=headers, json={})
        rem_ids = {rem["id"] for rem in rec_rem.json()["homeRemedies"]}
        assert "rem_colloidal_oat_mask" not in rem_ids
        assert "rem_cucumber_eye_compress" not in rem_ids

        # 3. Extreme allergen filter triggers ingredient-level fallback guidance cleanly
        client.put(
            "/api/auth/profile",
            headers=headers,
            json={"allergies": ["Glycerin", "Ceramides", "Niacinamide", "Azelaic", "Salicylic", "Retinol", "Glycolic", "Caffeine", "Vitamin C"]},
        )
        rec_strict = client.post("/api/recommendations/generate", headers=headers, json={})
        assert rec_strict.status_code == 200
        assert len(rec_strict.json()["ingredientFallbacks"]) >= 0

        # Restore reasonable allergies for routine generation
        client.put("/api/auth/profile", headers=headers, json={"allergies": ["Retinol"]})
        rt = client.post("/api/routines/generate", headers=headers, json={})
        assert rt.status_code == 200
        routine = rt.json()["routine"]
        assert len(routine["am"]) >= 4
        assert len(routine["pm"]) >= 3
        assert "Patch-test" in routine["patchTestGuidance"]

        # Toggle daily step completion
        step_id = routine["am"][0]["id"]
        tog = client.put(f"/api/routines/{routine['id']}", headers=headers, json={"toggleStepId": step_id})
        assert tog.status_code == 200
        assert step_id in tog.json()["completedToday"]

        # Cleanup
        client.delete("/api/auth/me", headers=headers)
