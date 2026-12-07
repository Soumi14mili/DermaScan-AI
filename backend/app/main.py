import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi import _rate_limit_exceeded_handler

from app.core.config import REPO_ROOT, settings
from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.database.session import Base, SessionLocal, engine
from app.models.entities import SkinProfile, User
from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.analysis import router as analysis_router
from app.api.assistant import router as assistant_router
from app.api.products import router as products_router
from app.api.progress import router as progress_router
from app.api.recommendations import router as recommendations_router
from app.api.routines import router as routines_router

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def get_model_status_payload() -> dict:
    from ml.inference.predictor import get_predictor

    predictor = get_predictor(settings.MODEL_CHECKPOINT_PATH, settings.YOLO_CHECKPOINT_PATH)
    return predictor.metadata()


def _bootstrap_admin_from_env() -> None:
    if not settings.ADMIN_BOOTSTRAP_EMAIL or not settings.ADMIN_BOOTSTRAP_PASSWORD:
        return
    email = settings.ADMIN_BOOTSTRAP_EMAIL.strip().lower()
    with SessionLocal() as db:
        if db.query(User).filter(User.email == email).first():
            return
        admin = User(
            name="DermaScan Administrator",
            email=email,
            password_hash=hash_password(settings.ADMIN_BOOTSTRAP_PASSWORD),
            role="admin",
            status="active",
        )
        db.add(admin)
        db.flush()
        db.add(SkinProfile(user_id=admin.id, selected_skin_type="normal"))
        db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.services.recommendation_service import sync_verified_products_seed

    Base.metadata.create_all(bind=engine)
    _bootstrap_admin_from_env()
    with SessionLocal() as db:
        sync_verified_products_seed(db)
    yield


app = FastAPI(
    title="DermaScan AI API",
    description=(
        "AI-powered cosmetic facial skin assessment, quality validation, and personalized "
        "skincare recommendation backend. Cosmetic visual assessment only; not for medical diagnosis."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin_router)
app.include_router(auth_router)
app.include_router(analysis_router)
app.include_router(assistant_router)
app.include_router(products_router)
app.include_router(progress_router)
app.include_router(recommendations_router)
app.include_router(routines_router)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "type": exc.__class__.__name__},
    )


@app.get("/api/health", tags=["system"])
def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "database_dialect": engine.dialect.name,
        "model": get_model_status_payload(),
    }


@app.get("/api/model/status", tags=["system"])
def model_status():
    return get_model_status_payload()
