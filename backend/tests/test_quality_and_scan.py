from pathlib import Path
import io

import numpy as np
from PIL import Image
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


REPO_ROOT = Path(__file__).resolve().parents[2]
HERO_FACE = REPO_ROOT / "frontend" / "src" / "assets" / "hero-face.png"
PRODUCTS_IMG = REPO_ROOT / "frontend" / "src" / "assets" / "products.png"


def _auth_headers(client: TestClient, email: str = "scan.test@dermascan.example") -> dict:
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Scan Tester",
            "email": email,
            "password": "StrongPassword123!",
            "skinType": "normal",
            "goals": ["pores"],
        },
    )
    if reg.status_code == 409:
        login = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123!"})
        token = login.json()["access_token"]
    else:
        assert reg.status_code == 201
        token = reg.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_quality_validation_and_unconfigured_model_behavior(monkeypatch, tmp_path: Path):
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # 1. Valid portrait passes face detection and extracts 6 facial regions
        with HERO_FACE.open("rb") as f:
            res = client.post(
                "/api/analysis/validate-quality",
                headers=headers,
                files={"file": ("hero-face.png", f, "image/png")},
            )
        assert res.status_code == 200
        body = res.json()
        assert body["quality"]["faceDetected"] is True
        assert set(body["regions"].keys()) == {"forehead", "underEyes", "nose", "leftCheek", "rightCheek", "chin"}

        # 2. Non-face image (blank gray image) is rejected
        blank = Image.fromarray(np.full((600, 600, 3), 120, dtype=np.uint8))
        buf = io.BytesIO()
        blank.save(buf, format="PNG")
        buf.seek(0)
        res_blank = client.post(
            "/api/analysis/validate-quality",
            headers=headers,
            files={"file": ("blank.png", buf, "image/png")},
        )
        assert res_blank.status_code == 200
        assert res_blank.json()["quality"]["faceDetected"] is False
        assert res_blank.json()["quality"]["passed"] is False

        # 3. Scanning non-face image fails with 422 NO_FACE_DETECTED
        buf.seek(0)
        scan_blank = client.post(
            "/api/analysis/scan",
            headers=headers,
            data={"source": "upload", "processing_consent": "true"},
            files={"file": ("blank.png", buf, "image/png")},
        )
        assert scan_blank.status_code == 422
        assert scan_blank.json()["detail"]["code"] == "NO_FACE_DETECTED"

        # 4. Scanning valid face without consent fails with 400
        with HERO_FACE.open("rb") as f:
            no_consent = client.post(
                "/api/analysis/scan",
                headers=headers,
                data={"source": "upload", "processing_consent": "false"},
                files={"file": ("hero-face.png", f, "image/png")},
            )
        assert no_consent.status_code == 400

        # 5. Scanning valid face when ML checkpoint is missing returns honest 503 (never fake scores)
        monkeypatch.setattr(settings, "MODEL_CHECKPOINT_PATH", str(tmp_path / "missing_model.pt"))
        with HERO_FACE.open("rb") as f:
            scan_res = client.post(
                "/api/analysis/scan",
                headers=headers,
                data={"source": "upload", "processing_consent": "true", "retain_image_consent": "false"},
                files={"file": ("hero-face.png", f, "image/png")},
            )
        assert scan_res.status_code == 503
        assert scan_res.json()["detail"]["code"] == "MODEL_NOT_CONFIGURED"

        # 6. Restore real trained checkpoint and verify end-to-end scan + temporary image privacy
        monkeypatch.undo()
        if Path(settings.MODEL_CHECKPOINT_PATH).exists():
            with HERO_FACE.open("rb") as f:
                ok_scan = client.post(
                    "/api/analysis/scan",
                    headers=headers,
                    data={"source": "upload", "processing_consent": "true", "retain_image_consent": "false"},
                    files={"file": ("hero-face.png", f, "image/png")},
                )
            assert ok_scan.status_code == 201
            sbody = ok_scan.json()
            assert sbody["modelConfigured"] is True
            assert sbody["imageRetained"] is False
            assert sbody["image"] is None
            assert len(sbody["regions"]) == 6
            assert set(sbody["concerns"].keys()) == {"acne", "pigmentation", "pores", "redness", "texture", "dryness", "darkCircles"}

        # Cleanup test user
        client.delete("/api/auth/me", headers=headers)
