"""Admin routes (role officer|admin): analytics, users, scheme CRUD, reports, dashboard."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import client_ip, require_officer_or_admin
from app.middleware.rate_limit import rate_limit
from app.models import AuditLog, Scheme, SchemeCategory, User
from app.schemas import SchemeIn, SchemeUpdateIn, UserStatusUpdate
from app.services import ai_provider, analytics_service, scheme_service

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_officer_or_admin)])


def audit(db: Session, request: Request, actor: User, action: str, entity_type: str, entity_id: str | None, old=None, new=None) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id,
            actor_role=actor.role,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            old_values=old,
            new_values=new,
            ip_address=client_ip(request),
        )
    )
    db.commit()


# ------------------------------------------------------------------ analytics


@router.get("/analytics/summary")
def analytics_summary(db: Session = Depends(get_db)) -> dict:
    return analytics_service.summary(db)


@router.get("/analytics/schemes-trending")
def analytics_trending(days: int = Query(7, ge=1, le=90), db: Session = Depends(get_db)) -> dict:
    return {"period_days": days, "items": scheme_service.trending_schemes(db, days=days, limit=10)}


@router.get("/analytics/districts")
def analytics_districts(db: Session = Depends(get_db)) -> dict:
    return {"items": analytics_service.top_states(db)}


# ------------------------------------------------------------------ users


@router.get("/users")
def list_users(
    q: str | None = None,
    role: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(User)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like)))
    if role:
        query = query.filter(User.role == role)
    total = query.count()
    rows = query.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "phone": u.phone,
                "role": u.role,
                "state": u.state,
                "occupation": u.occupation,
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat() + "Z" if u.created_at else None,
                "last_login_at": u.last_login_at.isoformat() + "Z" if u.last_login_at else None,
            }
            for u in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: UserStatusUpdate,
    request: Request,
    actor: User = Depends(require_officer_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    old = {"is_active": user.is_active, "role": user.role}
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.role is not None:
        if actor.role != "admin":
            raise HTTPException(status_code=403, detail="Only admins may change roles")
        user.role = payload.role
    db.commit()
    audit(
        db, request, actor, "update", "user", user.id,
        old=old, new={"is_active": user.is_active, "role": user.role},
    )
    return {"id": user.id, "is_active": user.is_active, "role": user.role}


# ------------------------------------------------------------------ schemes


def _resolve_category(db: Session, name_or_slug: str) -> SchemeCategory:
    category = (
        db.query(SchemeCategory)
        .filter(or_(SchemeCategory.name == name_or_slug, SchemeCategory.slug == name_or_slug.lower()))
        .first()
    )
    if category is None:
        category = SchemeCategory(name=name_or_slug, slug=name_or_slug.lower().replace(" ", "-"))
        db.add(category)
        db.flush()
    return category


def _schedule_rag_rebuild(db: Session, background_tasks: BackgroundTasks) -> None:
    """Re-index RAG after a scheme mutation, off the request path.

    The persisted index is invalidated and rebuilt from the knowledge base +
    every currently active scheme in a background thread.
    """
    scheme_dicts = [
        s.to_dict()
        for s in db.query(Scheme).filter(Scheme.is_active.is_(True)).all()
    ]
    background_tasks.add_task(ai_provider.rebuild_rag, scheme_dicts)


@router.post("/schemes", status_code=201)
def create_scheme(
    payload: SchemeIn,
    request: Request,
    background_tasks: BackgroundTasks,
    actor: User = Depends(require_officer_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    if db.get(Scheme, payload.id) is not None:
        raise HTTPException(status_code=409, detail=f"Scheme '{payload.id}' already exists")
    scheme = Scheme(
        id=payload.id,
        name=payload.name,
        name_hi=payload.name_hi,
        category_id=_resolve_category(db, payload.category).id,
        description=payload.description,
        benefits=payload.benefits,
        criteria=payload.criteria,
        documents=payload.documents,
        apply_url=payload.apply_url,
        deadline=payload.deadline,
        status=payload.status,
        is_active=payload.is_active,
        tags=payload.tags,
    )
    db.add(scheme)
    db.commit()
    audit(db, request, actor, "create", "scheme", scheme.id, new={"name": scheme.name})
    if ai_provider.AI_AVAILABLE:
        _schedule_rag_rebuild(db, background_tasks)
    return scheme.to_dict()


@router.patch("/schemes/{scheme_id}")
def update_scheme(
    scheme_id: str,
    payload: SchemeUpdateIn,
    request: Request,
    background_tasks: BackgroundTasks,
    actor: User = Depends(require_officer_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    scheme = db.get(Scheme, scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail="Scheme not found")
    old = scheme.to_dict()
    data = payload.model_dump(exclude_unset=True)
    if "category" in data:
        scheme.category_id = _resolve_category(db, data.pop("category")).id
    for field, value in data.items():
        setattr(scheme, field, value)
    db.commit()
    audit(db, request, actor, "update", "scheme", scheme.id, old=old, new=scheme.to_dict())
    if ai_provider.AI_AVAILABLE:
        _schedule_rag_rebuild(db, background_tasks)
    return scheme.to_dict()


@router.delete("/schemes/{scheme_id}")
def delete_scheme(
    scheme_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
    actor: User = Depends(require_officer_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    scheme = db.get(Scheme, scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail="Scheme not found")
    old = scheme.to_dict()
    scheme.is_active = False  # soft delete (audit trail / eligibility history)
    scheme.status = "inactive"
    db.commit()
    audit(db, request, actor, "delete", "scheme", scheme.id, old=old)
    if ai_provider.AI_AVAILABLE:
        _schedule_rag_rebuild(db, background_tasks)  # deindexed: rebuild drops inactive schemes
    return {"message": "Scheme deactivated", "id": scheme.id}


# ------------------------------------------------------------------ reports


@router.get("/reports/usage")
def usage_report(
    request: Request,
    days: int = Query(30, ge=1, le=365),
    actor: User = Depends(require_officer_or_admin),
    db: Session = Depends(get_db),
):
    csv_text = analytics_service.usage_csv(db, days=days)
    audit(db, request, actor, "export", "usage_report", None, new={"days": days})
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=usage_report.csv"},
    )


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db)) -> dict:
    return {
        "summary": analytics_service.summary(db),
        "top_states": analytics_service.top_states(db, limit=5),
        "ai_engine": ai_provider.AI_AVAILABLE,
    }
