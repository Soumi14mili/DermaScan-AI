from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


SkinTypeLiteral = Literal["oily", "dry", "combination", "normal", "sensitive"]
SensitivityLiteral = Literal["low", "moderate", "high"]
BudgetLiteral = Literal["low", "mid", "high"]
ClimateLiteral = Literal["humid", "dry", "temperate"]
ConcernLiteral = Literal[
    "acne",
    "pigmentation",
    "pores",
    "redness",
    "texture",
    "dryness",
    "darkCircles",
]


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    age: Optional[int] = Field(default=28, ge=13, le=100)
    ageRange: str = Field(default="25-34", max_length=32)
    skinType: SkinTypeLiteral = "normal"
    sensitivity: SensitivityLiteral = "low"
    allergies: List[str] = Field(default_factory=list)
    budget: BudgetLiteral = "mid"
    goals: List[ConcernLiteral] = Field(default_factory=list)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    ageRange: Optional[str] = Field(default=None, max_length=32)
    age: Optional[int] = Field(default=None, ge=13, le=100)
    skinType: Optional[SkinTypeLiteral] = None
    sensitivity: Optional[SensitivityLiteral] = None
    allergies: Optional[List[str]] = None
    budget: Optional[BudgetLiteral] = None
    goals: Optional[List[ConcernLiteral]] = None
    fragranceFree: Optional[bool] = None
    vegan: Optional[bool] = None
    notifications: Optional[bool] = None
    climate: Optional[ClimateLiteral] = None


class UserProfileOut(BaseModel):
    id: str
    name: str
    email: str
    role: str
    status: str
    createdAt: datetime
    ageRange: str
    age: int
    skinType: str
    sensitivity: str
    goals: List[str]
    budget: str
    allergies: List[str]
    fragranceFree: bool
    vegan: bool
    notifications: bool
    climate: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileOut
