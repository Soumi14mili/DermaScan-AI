import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def _uuid() -> str:
    return uuid.uuid4().hex


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="user", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    profile: Mapped["SkinProfile"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    scans: Mapped[list["SkinAnalysis"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class SkinProfile(Base):
    __tablename__ = "skin_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    age_range: Mapped[str] = mapped_column(String(32), default="25-34", nullable=False)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selected_skin_type: Mapped[str] = mapped_column(String(32), default="normal", nullable=False)
    sensitivity: Mapped[str] = mapped_column(String(32), default="low", nullable=False)
    allergies: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    budget: Mapped[str] = mapped_column(String(16), default="mid", nullable=False)
    skincare_goals: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    fragrance_free: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    vegan: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    climate: Mapped[str] = mapped_column(String(32), default="temperate", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="profile")


class SkinAnalysis(Base):
    __tablename__ = "skin_analyses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    source: Mapped[str] = mapped_column(String(20), default="upload", nullable=False)
    visual_concerns: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    confidence_scores: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    overall_score: Mapped[int] = mapped_column(Integer, nullable=False)
    facial_regions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    detections: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    image_quality: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    model_version: Mapped[str] = mapped_column(String(120), nullable=False)
    model_configured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    processing_consent: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    image_retained: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    thumbnail_data_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    user: Mapped["User"] = relationship(back_populates="scans")


class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    brand: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    tone: Mapped[str] = mapped_column(String(32), default="#efe6d8", nullable=False)
    size: Mapped[str] = mapped_column(String(40), default="50 ml", nullable=False)
    rating: Mapped[float] = mapped_column(Float, default=4.5, nullable=False)
    reviews: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    texture: Mapped[str] = mapped_column(String(80), default="Lotion", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    usage_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    ingredients: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    incompatibilities: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    target_concerns: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    suitable_skin_types: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    fragrance_free: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    vegan: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    price: Mapped[float] = mapped_column(Float, nullable=False)
    source_url: Mapped[str] = mapped_column(String(500), nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Recommendation(Base):
    __tablename__ = "recommendations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    scan_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("skin_analyses.id", ondelete="SET NULL"), index=True, nullable=True
    )
    recommended_products: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    recommendation_reasons: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    ingredient_fallbacks: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Routine(Base):
    __tablename__ = "routines"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    scan_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("skin_analyses.id", ondelete="SET NULL"), nullable=True
    )
    morning_routine: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    evening_routine: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    weekly_routine: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    conflicts_separated: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    patch_test_guidance: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )


class RoutineLog(Base):
    __tablename__ = "routine_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    date_key: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    completed_steps: Mapped[list] = mapped_column(JSON, default=list, nullable=False)


class TokenBlocklist(Base):
    __tablename__ = "token_blocklist"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    jti: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
