"""Pydantic v2 request/response schemas (mirrors app/models)."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _check_email(value: str | None) -> str | None:
    if value is not None and not EMAIL_RE.match(value):
        raise ValueError("invalid email address")
    return value


# --------------------------------------------------------------------------- auth


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    email: str
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=6, max_length=128)
    preferred_language: str = "en"

    _email = field_validator("email")(_check_email)


class VerifyOTPRequest(BaseModel):
    email: str | None = None
    phone: str | None = None
    otp_code: str

    _email = field_validator("email")(_check_email)


class LoginRequest(BaseModel):
    email: str
    password: str

    _email = field_validator("email")(_check_email)


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: str

    _email = field_validator("email")(_check_email)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str | None = None
    phone: str | None = None
    role: str
    preferred_language: str
    is_active: bool
    is_verified: bool
    created_at: datetime | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


# --------------------------------------------------------------------------- users


class UserUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    preferred_language: str | None = None


class EligibilityProfile(BaseModel):
    age: int | None = Field(default=None, ge=0, le=120)
    gender: str | None = None
    annual_income: float | None = Field(default=None, ge=0)
    occupation: str | None = None
    state: str | None = None
    category: str | None = None
    education: str | None = None
    disability: bool = False
    disability_percent: float | None = Field(default=None, ge=0, le=100)
    is_farmer: bool = False
    is_student: bool = False


class NotificationPreferences(BaseModel):
    in_app: bool = True
    push: bool = True
    sms: bool = False
    email: bool = False
    deadline_alerts: bool = True
    scheme_updates: bool = True


class BookmarkRequest(BaseModel):
    scheme_id: str


# --------------------------------------------------------------------------- schemes


class SchemeIn(BaseModel):
    id: str = Field(min_length=2, max_length=100)
    name: str
    name_hi: str | None = None
    category: str
    description: str
    benefits: str | None = None
    criteria: dict[str, Any] = Field(default_factory=dict)
    documents: list[str] = Field(default_factory=list)
    apply_url: str | None = None
    deadline: str | None = None
    status: str = "active"
    is_active: bool = True
    tags: list[str] = Field(default_factory=list)


class SchemeUpdateIn(BaseModel):
    name: str | None = None
    name_hi: str | None = None
    category: str | None = None
    description: str | None = None
    benefits: str | None = None
    criteria: dict[str, Any] | None = None
    documents: list[str] | None = None
    apply_url: str | None = None
    deadline: str | None = None
    status: str | None = None
    is_active: bool | None = None
    tags: list[str] | None = None


# --------------------------------------------------------------------------- ai


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=4000)
    language: str = "en"


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    target_lang: str
    source_lang: str = "en"


class EligibilityRequest(BaseModel):
    profile: EligibilityProfile


class SummarizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    language: str = "en"


# ---------------------------------------------------------------------------- forms


class FormAnswersIn(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)


# --------------------------------------------------------------------------- documents


class DocumentTypeRequest(BaseModel):
    doc_type: str


# --------------------------------------------------------------------------- admin


class UserStatusUpdate(BaseModel):
    is_active: bool | None = None
    role: Literal["citizen", "officer", "admin"] | None = None


class ChatMessageOut(BaseModel):
    id: str
    role: str
    content: str
    sources: list[Any] = Field(default_factory=list)
    intent: str | None = None
    confidence: float | None = None
    created_at: str | None = None
