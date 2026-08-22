"""Notification routes: list, mark read, preferences."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import NotificationPreferences
from app.services import notification_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
@router.get("/")
def list_notifications(
    unread_only: bool = False, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    items, unread, total = notification_service.list_notifications(db, user, unread_only=unread_only)
    return {
        "items": [
            {
                "id": n.id,
                "type": n.type,
                "title": n.title,
                "body": n.body,
                "data": n.data or {},
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() + "Z" if n.created_at else None,
            }
            for n in items
        ],
        "unread_count": unread,
        "total": total,
    }


@router.patch("/{notification_id}/read")
def mark_read(
    notification_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    notification = notification_service.mark_read(db, user, notification_id)
    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"id": notification.id, "is_read": notification.is_read}


@router.post("/preferences")
def preferences(
    payload: NotificationPreferences, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    merged = notification_service.update_preferences(user, payload.model_dump())
    db.commit()
    return {"notification_preferences": merged}
