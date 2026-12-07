import json
import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.security import create_access_token, hash_password
from app.database.session import Base, SessionLocal, engine
from app.main import app
from app.models.entities import Product, SkinAnalysis, SkinProfile, User


def test_admin_rbac_privacy_and_product_crud():
    Base.metadata.create_all(bind=engine)
    suffix = uuid.uuid4().hex[:8]
    admin_email = f"admin.{suffix}@dermascan.example"
    member_email = f"member.{suffix}@dermascan.example"
    created_product_id = None

    with SessionLocal() as db:
        admin_user = User(
            name="Admin Tester",
            email=admin_email,
            password_hash=hash_password("AdminSecret123!"),
            role="admin",
            status="active",
        )
        member_user = User(
            name="Member Tester",
            email=member_email,
            password_hash=hash_password("MemberSecret123!"),
            role="user",
            status="active",
        )
        db.add_all([admin_user, member_user])
        db.flush()

        db.add(SkinProfile(user_id=admin_user.id, selected_skin_type="normal"))
        db.add(
            SkinProfile(
                user_id=member_user.id,
                selected_skin_type="sensitive",
                allergies=["PRIVATE_ALLERGY_MARKER"],
            )
        )
        db.add(
            SkinAnalysis(
                user_id=member_user.id,
                created_at=datetime.now(timezone.utc),
                source="upload",
                visual_concerns={"acne": 32, "pigmentation": 44, "pores": 40, "redness": 20, "texture": 25, "dryness": 18, "darkCircles": 22},
                confidence_scores={"acne": 0.61, "pigmentation": 0.67, "pores": 0.63, "redness": 0.45, "texture": 0.52, "dryness": 0.41, "darkCircles": 0.49},
                overall_score=72,
                facial_regions=[],
                detections=[],
                image_quality={"score": 88, "passed": True, "faceDetected": True, "detector": "opencv", "checks": []},
                model_version="test-verified-checkpoint",
                model_configured=True,
                processing_consent=True,
                image_retained=True,
                thumbnail_data_url="data:image/png;base64,SENSITIVE_FACIAL_IMAGE_DO_NOT_LEAK",
            )
        )
        db.commit()
        admin_id = admin_user.id
        member_id = member_user.id

    admin_token, _, _ = create_access_token(admin_id, "admin")
    member_token, _, _ = create_access_token(member_id, "user")
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    try:
        with TestClient(app) as client:
            # 1. Non-admin RBAC enforcement
            assert client.get("/api/admin/dashboard").status_code == 401
            assert client.get("/api/admin/dashboard", headers=member_headers).status_code == 403
            assert client.get("/api/admin/users", headers=member_headers).status_code == 403
            assert (
                client.post(
                    "/api/admin/products",
                    headers=member_headers,
                    json={
                        "name": "Unauthorized Item",
                        "brand": "Test",
                        "category": "serum",
                        "price": 19.0,
                        "sourceUrl": "https://example.com/item",
                    },
                ).status_code
                == 403
            )

            # 2. Dashboard aggregate telemetry & strict privacy verification
            dash_res = client.get("/api/admin/dashboard", headers=admin_headers)
            assert dash_res.status_code == 200
            dash = dash_res.json()
            assert dash["kpis"]["totalUsers"] >= 2
            assert dash["kpis"]["totalScans"] >= 1
            assert len(dash["weeklyVolume"]) == 7
            assert "modelStatus" in dash
            assert len(dash["categoryCounts"]) >= 1
            dash_blob = json.dumps(dash)
            assert "SENSITIVE_FACIAL_IMAGE_DO_NOT_LEAK" not in dash_blob
            assert "thumbnail_data_url" not in dash_blob
            assert "PRIVATE_ALLERGY_MARKER" not in dash_blob

            # 3. Admin users listing & status toggle (privacy + self-lockout guard)
            users_res = client.get("/api/admin/users", headers=admin_headers)
            assert users_res.status_code == 200
            users_blob = json.dumps(users_res.json())
            assert "SENSITIVE_FACIAL_IMAGE_DO_NOT_LEAK" not in users_blob
            assert "PRIVATE_ALLERGY_MARKER" not in users_blob

            self_demote = client.put(
                f"/api/admin/users/{admin_id}",
                headers=admin_headers,
                json={"status": "suspended"},
            )
            assert self_demote.status_code == 400

            suspend = client.put(
                f"/api/admin/users/{member_id}",
                headers=admin_headers,
                json={"status": "suspended"},
            )
            assert suspend.status_code == 200
            assert suspend.json()["user"]["status"] == "suspended"
            assert client.get("/api/auth/me", headers=member_headers).status_code == 403

            reactivate = client.put(
                f"/api/admin/users/{member_id}",
                headers=admin_headers,
                json={"status": "active"},
            )
            assert reactivate.status_code == 200
            assert reactivate.json()["user"]["status"] == "active"

            # 4. Admin verified product CRUD
            create_prod = client.post(
                "/api/admin/products",
                headers=admin_headers,
                json={
                    "name": "Test Mineral Fluid SPF 50",
                    "brand": "Verified Lab",
                    "category": "sunscreen",
                    "price": 24.5,
                    "size": "50 ml",
                    "texture": "Lightweight fluid",
                    "ingredients": ["zinc-oxide", "niacinamide"],
                    "targets": ["pigmentation", "redness"],
                    "skinTypes": ["sensitive", "normal"],
                    "fragranceFree": True,
                    "vegan": True,
                    "sourceUrl": "https://www.verifiedlab.example/mineral-spf",
                },
            )
            assert create_prod.status_code == 201
            created_product = create_prod.json()["product"]
            created_product_id = created_product["id"]
            assert created_product["price"] == 24.5
            assert created_product["active"] is True

            update_prod = client.put(
                f"/api/admin/products/{created_product_id}",
                headers=admin_headers,
                json={"price": 26.0, "active": False},
            )
            assert update_prod.status_code == 200
            assert update_prod.json()["product"]["price"] == 26.0
            assert update_prod.json()["product"]["active"] is False

            del_prod = client.delete(f"/api/admin/products/{created_product_id}", headers=admin_headers)
            assert del_prod.status_code == 200
            assert del_prod.json()["deleted"] is True
            created_product_id = None
    finally:
        with SessionLocal() as db:
            if created_product_id:
                db.query(Product).filter(Product.id == created_product_id).delete(synchronize_session=False)
            db.query(SkinAnalysis).filter(SkinAnalysis.user_id.in_([admin_id, member_id])).delete(synchronize_session=False)
            db.query(User).filter(User.id.in_([admin_id, member_id])).delete(synchronize_session=False)
            db.commit()
