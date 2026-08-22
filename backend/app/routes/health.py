"""Health endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.database import check_database
from app.services import ai_provider

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict:
    settings = get_settings()
    return {
        "status": "ok" if check_database() else "degraded",
        "version": settings.VERSION,
        "ai_engine": ai_provider.AI_AVAILABLE,
        "database": check_database(),
    }
