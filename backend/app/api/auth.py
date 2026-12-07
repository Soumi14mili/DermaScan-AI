from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import limiter
from app.core.security import (
    create_access_token,
    decode_token,
    generate_reset_token,
    get_current_user,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.database.session import get_db
from app.models.entities import PasswordResetToken, SkinProfile, TokenBlocklist, User
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserProfileOut,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])
_bearer = HTTPBearer(auto_error=False)


def serialize_user(user: User) -> UserProfileOut:
    p = user.profile
    return UserProfileOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        status=user.status,
        createdAt=user.created_at,
        ageRange=p.age_range if p else "25-34",
        age=(p.age if p and p.age is not None else 28),
        skinType=p.selected_skin_type if p else "normal",
        sensitivity=p.sensitivity if p else "low",
        goals=list(p.skincare_goals) if p else [],
        budget=p.budget if p else "mid",
        allergies=list(p.allergies) if p else [],
        fragranceFree=bool(p.fragrance_free) if p else False,
        vegan=bool(p.vegan) if p else False,
        notifications=bool(p.notifications) if p else True,
        climate=p.climate if p else "temperate",
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.RATE_LIMIT_AUTH)
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="user",
        status="active",
        preferences={},
    )
    db.add(user)
    db.flush()

    profile = SkinProfile(
        user_id=user.id,
        age_range=payload.ageRange,
        age=payload.age,
        selected_skin_type=payload.skinType,
        sensitivity=payload.sensitivity,
        allergies=[a.strip() for a in payload.allergies if a.strip()],
        budget=payload.budget,
        skincare_goals=list(payload.goals),
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    token, _, _ = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=serialize_user(user))


@router.post("/login", response_model=AuthResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect.",
        )
    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been suspended.",
        )
    token, _, _ = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=serialize_user(user))


@router.post("/logout")
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
):
    if credentials:
        try:
            payload = decode_token(credentials.credentials)
            jti = payload.get("jti")
            exp = payload.get("exp")
            if jti and not db.query(TokenBlocklist).filter(TokenBlocklist.jti == jti).first():
                exp_dt = (
                    datetime.fromtimestamp(exp, tz=timezone.utc)
                    if exp
                    else datetime.now(timezone.utc) + timedelta(hours=2)
                )
                db.add(TokenBlocklist(jti=jti, expires_at=exp_dt))
                db.commit()
        except HTTPException:
            pass
    return {"ok": True, "message": "Signed out."}


@router.get("/me", response_model=UserProfileOut)
def get_me(user: User = Depends(get_current_user)):
    return serialize_user(user)


@router.put("/profile", response_model=UserProfileOut)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        user.name = payload.name.strip()
    p = user.profile
    if p is None:
        p = SkinProfile(user_id=user.id)
        db.add(p)

    if payload.ageRange is not None:
        p.age_range = payload.ageRange
    if payload.age is not None:
        p.age = payload.age
    if payload.skinType is not None:
        p.selected_skin_type = payload.skinType
    if payload.sensitivity is not None:
        p.sensitivity = payload.sensitivity
    if payload.allergies is not None:
        p.allergies = [a.strip() for a in payload.allergies if a.strip()]
    if payload.budget is not None:
        p.budget = payload.budget
    if payload.goals is not None:
        p.skincare_goals = list(payload.goals)
    if payload.fragranceFree is not None:
        p.fragrance_free = payload.fragranceFree
    if payload.vegan is not None:
        p.vegan = payload.vegan
    if payload.notifications is not None:
        p.notifications = payload.notifications
    if payload.climate is not None:
        p.climate = payload.climate

    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.post("/forgot-password")
@limiter.limit(settings.RATE_LIMIT_AUTH)
def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == payload.email).first()
    response: dict = {
        "ok": True,
        "message": "If an account exists for that email, password reset instructions have been generated.",
    }
    if user:
        raw_token, token_hash = generate_reset_token()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
                used=False,
            )
        )
        db.commit()
        if settings.ENVIRONMENT == "development":
            response["dev_reset_token"] = raw_token
    return response


@router.post("/reset-password")
@limiter.limit(settings.RATE_LIMIT_AUTH)
def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    token_hash = hash_reset_token(payload.token)
    record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used == False)  # noqa: E712
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )
    exp = record.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has expired.",
        )
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    user.password_hash = hash_password(payload.new_password)
    record.used = True
    db.commit()
    return {"ok": True, "message": "Password updated successfully."}


@router.delete("/me")
def delete_my_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(user)
    db.commit()
    return {"ok": True, "message": "Account and associated records deleted."}
