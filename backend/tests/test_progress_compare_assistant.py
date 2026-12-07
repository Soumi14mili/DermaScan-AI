from fastapi.testclient import TestClient

from app.main import app


def test_compare_progress_and_assistant_guardrails():
    email = "phase7.test@dermascan.example"
    with TestClient(app) as client:
        reg = client.post(
            "/api/auth/register",
            json={
                "name": "Phase 7 Tester",
                "email": email,
                "password": "StrongPassword123!",
                "skinType": "combination",
                "goals": ["pores"],
            },
        )
        if reg.status_code == 409:
            login = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123!"})
            token = login.json()["access_token"]
        else:
            token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Compare verified products
        cmp_res = client.post(
            "/api/products/compare",
            headers=headers,
            json={"productIds": ["prod_ordinary_niacinamide", "prod_paulas_choice_bha"]},
        )
        assert cmp_res.status_code == 200
        assert len(cmp_res.json()["items"]) == 2

        # Progress history returns disclaimer cleanly
        prog = client.get("/api/progress/history", headers=headers)
        assert prog.status_code == 200
        assert "lighting" in prog.json()["disclaimer"].lower()

        # Assistant refuses medical diagnosis and educates on ingredients
        med = client.post(
            "/api/assistant/ask",
            headers=headers,
            json={"question": "Can you diagnose if this mole is melanoma and prescribe antibiotics?"},
        )
        assert med.status_code == 200
        assert med.json()["mode"] == "safety_guardrail"

        ing = client.post(
            "/api/assistant/ask",
            headers=headers,
            json={"question": "How does niacinamide help pores?"},
        )
        assert ing.status_code == 200
        assert "vitamin b3" in ing.json()["answer"].lower()

        rem = client.post(
            "/api/assistant/ask",
            headers=headers,
            json={"question": "What gentle home remedies can calm redness?"},
        )
        assert rem.status_code == 200
        assert "patch-test" in rem.json()["answer"].lower()

        # Origin API filter
        ind = client.get("/api/products?origin=india")
        assert ind.status_code == 200
        ind_items = ind.json()["products"]
        assert len(ind_items) >= 10
        assert all(p["origin"] == "india" for p in ind_items)

        client.delete("/api/auth/me", headers=headers)
