from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings, settings
from app.main import app


def test_health_and_model_status(monkeypatch, tmp_path: Path):
    cfg = Settings(CORS_ORIGINS="https://example.vercel.app/, http://localhost:5173/ ")
    assert cfg.cors_origins_list == ["https://example.vercel.app", "http://localhost:5173"]

    with TestClient(app) as client:
        # 1. Verify honest not_configured reporting when checkpoint is absent
        monkeypatch.setattr(settings, "MODEL_CHECKPOINT_PATH", str(tmp_path / "missing_checkpoint.pt"))
        mres = client.get("/api/model/status")
        assert mres.status_code == 200
        mbody = mres.json()
        assert mbody["configured"] is False
        assert mbody["trained"] is False
        assert mbody["status"] == "not_configured"

        # 2. Verify live checkpoint status if trained model exists
        monkeypatch.undo()
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["app"] == "DermaScan AI"
        ckpt_path = Path(settings.MODEL_CHECKPOINT_PATH)
        if ckpt_path.exists():
            assert body["model"]["configured"] is True
            assert body["model"]["trained"] is True
            assert body["model"]["status"] == "ready"
        else:
            assert body["model"]["status"] == "not_configured"
