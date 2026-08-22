"""User routes: profile, documents, chat sessions, notifications, bookmarks."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import ChatSession, Document, Notification, Scheme, User
from app.schemas import BookmarkRequest, EligibilityProfile, NotificationPreferences, UserUpdate
from app.services import notification_service

router = APIRouter(prefix="/users", tags=["users"])


def _me_out(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "preferred_language": user.preferred_language,
        "is_active": user.is_active,
        "is_verified": user.is_verified,
        "profile": user.profile_dict(),
        "bookmarks": user.bookmarks or [],
        "notification_preferences": user.notification_preferences or {},
        "last_login_at": user.last_login_at.isoformat() + "Z" if user.last_login_at else None,
        "created_at": user.created_at.isoformat() + "Z" if user.created_at else None,
    }


@router.get("/me")
def get_me(user: User = Depends(get_current_user)) -> dict:
    return _me_out(user)


@router.patch("/me")
def update_me(payload: UserUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.phone is not None:
        if db.query(User).filter(User.phone == payload.phone, User.id != user.id).first():
            raise HTTPException(status_code=409, detail="Phone already in use")
        user.phone = payload.phone
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    db.commit()
    return _me_out(user)


@router.post("/me/profile")
def update_profile(
    payload: EligibilityProfile,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    data = payload.model_dump()
    for field, value in data.items():
        setattr(user, field, value)
    db.commit()
    return {"message": "Profile updated", "profile": user.profile_dict()}


@router.get("/me/documents")
def my_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    rows = db.query(Document).filter(Document.user_id == user.id, Document.deleted_at.is_(None)).all()
    return {
        "items": [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "file_name": d.file_name,
                "status": d.status,
                "fields": d.extracted_fields or {},
                "uploaded_at": d.created_at.isoformat() + "Z" if d.created_at else None,
            }
            for d in rows
        ],
        "total": len(rows),
    }


@router.get("/me/chat-sessions")
def my_chat_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    rows = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == user.id, ChatSession.is_active.is_(True))
        .order_by(ChatSession.last_message_at.desc().nullslast(), ChatSession.created_at.desc())
        .all()
    )
    return {
        "items": [
            {
                "id": s.id,
                "title": s.title,
                "language": s.language,
                "message_count": len(s.messages),
                "last_message_at": s.last_message_at.isoformat() + "Z" if s.last_message_at else None,
                "created_at": s.created_at.isoformat() + "Z" if s.created_at else None,
            }
            for s in rows
        ],
        "total": len(rows),
    }


@router.get("/me/notifications")
def my_notifications(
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


@router.patch("/me/notification-preferences")
def my_notification_preferences(
    preferences: NotificationPreferences, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    merged = notification_service.update_preferences(user, preferences.model_dump())
    db.commit()
    return {"notification_preferences": merged}


@router.get("/me/bookmarks")
def my_bookmarks(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    ids = user.bookmarks or []
    schemes = [db.get(Scheme, sid) for sid in ids]
    return {
        "items": [
            {"id": s.id, "name": s.name, "name_hi": s.name_hi, "benefits": s.benefits}
            for s in schemes
            if s is not None
        ],
        "total": len(ids),
    }


@router.post("/me/bookmarks", status_code=201)
def add_bookmark(
    payload: BookmarkRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if db.get(Scheme, payload.scheme_id) is None:
        raise HTTPException(status_code=404, detail="Scheme not found")
    bookmarks = user.bookmarks or []
    if payload.scheme_id not in bookmarks:
        user.bookmarks = bookmarks + [payload.scheme_id]  # new list -> change detected
        db.commit()
    return {"bookmarks": user.bookmarks or []}


@router.delete("/me/bookmarks/{scheme_id}")
def remove_bookmark(
    scheme_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    bookmarks = user.bookmarks or []
    if scheme_id in bookmarks:
        user.bookmarks = [b for b in bookmarks if b != scheme_id]  # new list
        db.commit()
    return {"bookmarks": user.bookmarks or []}
