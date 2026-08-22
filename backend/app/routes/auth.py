"""Auth routes: register, verify-otp, login, refresh, logout, forgot-password."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_token_pair, decode_refresh_token, hash_password, verify_password
from app.auth.jwt import create_access_token
from app.config import DEMO_OTP_CODE, get_settings
from app.database import get_db
from app.deps import get_current_user
from app.middleware.rate_limit import rate_limit
from app.models import Notification, User
from app.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    VerifyOTPRequest,
)
from app.services import analytics_service

import jwt as pyjwt

router = APIRouter(prefix="/auth", tags=["auth"])

_OTP_TTL_MINUTES = 10


def _user_response(user: User) -> dict:
    return UserOut.model_validate(user).model_dump()


def _token_payload(user: User) -> dict:
    access, refresh = create_token_pair(user.id, user.role)
    settings = get_settings()
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": _user_response(user),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit("auth"))])
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    if db.query(User).filter(User.phone == payload.phone).first():
        raise HTTPException(status_code=409, detail="Phone already registered")

    user = User(
        name=payload.name.strip(),
        email=email,
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role="citizen",
        preferred_language=payload.preferred_language or "en",
        otp_code=DEMO_OTP_CODE,
        otp_expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=_OTP_TTL_MINUTES),
    )
    db.add(user)
    db.flush()
    db.add(
        Notification(
            user_id=user.id,
            type="system",
            title="Verify your account",
            body=(
                f"Your JanMitra verification code is {DEMO_OTP_CODE} (demo mode: every OTP is {DEMO_OTP_CODE}). "
                "It expires in 10 minutes."
            ),
            data={"otp": True},
        )
    )
    db.commit()
    analytics_service.log_event(db, "user_registered", user_id=user.id)
    return {
        "user": _user_response(user),
        "message": "Registered. Verify with POST /auth/verify-otp (demo code 123456).",
        "requires_otp": True,
    }


@router.post("/verify-otp", dependencies=[Depends(rate_limit("auth"))])
def verify_otp(payload: VerifyOTPRequest, db: Session = Depends(get_db)) -> dict:
    query = db.query(User)
    user = (
        query.filter(User.email == (payload.email or "").lower().strip()).first()
        if payload.email
        else query.filter(User.phone == payload.phone).first()
    )
    if user is None:
        raise HTTPException(status_code=404, detail="Account not found")
    if user.otp_code != payload.otp_code:
        raise HTTPException(status_code=401, detail="Invalid OTP")
    if user.otp_expires_at and user.otp_expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(status_code=401, detail="OTP expired")
    user.is_verified = True
    user.otp_code = None
    db.commit()
    return _token_payload(user)


@router.post("/login", dependencies=[Depends(rate_limit("auth"))])
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")
    user.last_login_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    analytics_service.log_event(db, "user_login", user_id=user.id)
    return _token_payload(user)


@router.post("/refresh", dependencies=[Depends(rate_limit("auth"))])
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)) -> dict:
    try:
        claims = decode_refresh_token(payload.refresh_token)
    except pyjwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Refresh token expired") from exc
    except pyjwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid refresh token") from exc
    user = db.get(User, claims.get("sub"))
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return _token_payload(user)


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    # Stateless JWTs: "logout" is acknowledged client-side; we log the event.
    analytics_service.log_event(db, "user_logout", user_id=user.id)
    return {"message": "Logged out"}


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(rate_limit("auth"))])
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)) -> dict:
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if user is None:
        # Never reveal account existence (docs 4.5); demo returns nothing here.
        return {"message": "If the account exists, a reset token has been sent"}
    # Demo mode: return a short-lived reset token instead of sending email.
    reset_token = create_access_token(user.id, user.role)  # 30-min TTL, demo only
    return {
        "message": "Demo mode: reset token returned instead of emailing",
        "reset_token": reset_token,
        "otp_hint": DEMO_OTP_CODE,
    }
