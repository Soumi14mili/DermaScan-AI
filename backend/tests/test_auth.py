from fastapi.testclient import TestClient

from app.main import app


def test_register_login_profile_reset_logout():
    email = "aria.test@dermascan.example"
    with TestClient(app) as client:
        # Clean up if leftover from earlier test run
        reg = client.post(
            "/api/auth/register",
            json={
                "name": "Aria Test",
                "email": email,
                "password": "StrongPassword123!",
                "age": 27,
                "ageRange": "25-34",
                "skinType": "combination",
                "sensitivity": "moderate",
                "allergies": ["Fragrance"],
                "budget": "mid",
                "goals": ["pores", "pigmentation"],
            },
        )
        if reg.status_code == 409:
            login_existing = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123!"})
            assert login_existing.status_code == 200
            client.delete("/api/auth/me", headers={"Authorization": f"Bearer {login_existing.json()['access_token']}"})
            reg = client.post(
                "/api/auth/register",
                json={
                    "name": "Aria Test",
                    "email": email,
                    "password": "StrongPassword123!",
                    "age": 27,
                    "ageRange": "25-34",
                    "skinType": "combination",
                    "sensitivity": "moderate",
                    "allergies": ["Fragrance"],
                    "budget": "mid",
                    "goals": ["pores", "pigmentation"],
                },
            )

        assert reg.status_code == 201
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me = client.get("/api/auth/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["skinType"] == "combination"
        assert me.json()["allergies"] == ["Fragrance"]

        upd = client.put(
            "/api/auth/profile",
            headers=headers,
            json={"budget": "low", "allergies": ["Fragrance", "Retinol"], "fragranceFree": True},
        )
        assert upd.status_code == 200
        assert upd.json()["budget"] == "low"
        assert upd.json()["fragranceFree"] is True

        # Forgot + reset password flow
        fp = client.post("/api/auth/forgot-password", json={"email": email})
        assert fp.status_code == 200
        reset_tok = fp.json().get("dev_reset_token")
        assert reset_tok
        rp = client.post("/api/auth/reset-password", json={"token": reset_tok, "new_password": "NewPassword456!"})
        assert rp.status_code == 200

        # Logout revokes current JWT
        lo = client.post("/api/auth/logout", headers=headers)
        assert lo.status_code == 200
        blocked = client.get("/api/auth/me", headers=headers)
        assert blocked.status_code == 401

        # Re-login with new password and clean up
        relogin = client.post("/api/auth/login", json={"email": email, "password": "NewPassword456!"})
        assert relogin.status_code == 200
        new_headers = {"Authorization": f"Bearer {relogin.json()['access_token']}"}
        deleted = client.delete("/api/auth/me", headers=new_headers)
        assert deleted.status_code == 200
