"""Notification service: create, list, mark-read, preferences."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import Notification, User


def create_notification(
    db: Session,
    user_id: str,
    title: str,
    body: str,
    type_: str = "system",
    data: dict | None = None,
) -> Notification:
    notification = Notification(user_id=user_id, type=type_, title=title, body=body, data=data or {})
    db.add(notification)
    db.commit()
    return notification


def list_notifications(db: Session, user: User, unread_only: bool = False) -> tuple[list[Notification], int, int]:
    query = db.query(Notification).filter(Notification.user_id == user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    unread = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).count()
    items = query.order_by(Notification.created_at.desc()).all()
    return items, unread, len(items)


def mark_read(db: Session, user: User, notification_id: str) -> Notification | None:
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        return None
    notification.is_read = True
    notification.read_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return notification


def update_preferences(user: User, preferences: dict) -> dict:
    merged = dict(user.notification_preferences or {})
    merged.update(preferences or {})
    user.notification_preferences = merged
    return merged
