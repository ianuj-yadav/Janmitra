"""Scheme catalog service: listing, filtering, seeding, trending, related."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AnalyticsEvent, Scheme, SchemeCategory

logger = logging.getLogger("janmitra.schemes")


# --------------------------------------------------------------------- seeding


def seed_schemes(db: Session, force: bool = False) -> int:
    """Load datasets/schemes/schemes.json into the DB (no-op when non-empty)."""
    if not force and db.query(Scheme).count() > 0:
        return 0
    path = get_settings().schemes_json_path
    if not path.is_file():
        logger.warning("schemes file missing: %s", path)
        return 0
    payload = json.loads(path.read_text(encoding="utf-8"))

    existing_categories = {c.name: c for c in db.query(SchemeCategory).all()}
    for cat in payload.get("categories", []):
        if cat["name"] not in existing_categories:
            row = SchemeCategory(
                name=cat["name"], slug=cat["slug"], description=cat.get("description"), icon=cat.get("icon")
            )
            db.add(row)
            existing_categories[cat["name"]] = row
    db.flush()

    created = 0
    for item in payload.get("schemes", []):
        if db.get(Scheme, item["id"]) is not None:
            continue
        db.add(
            Scheme(
                id=item["id"],
                name=item["name"],
                name_hi=item.get("name_hi"),
                category_id=existing_categories[item["category"]].id,
                description=item.get("description", ""),
                benefits=item.get("benefits"),
                criteria=item.get("criteria") or {},
                documents=item.get("documents") or [],
                apply_url=item.get("apply_url"),
                deadline=item.get("deadline"),
                status=item.get("status", "active"),
                is_active=item.get("is_active", True),
                tags=item.get("tags") or [],
            )
        )
        created += 1
    db.commit()
    logger.info("seeded %d schemes (%d skipped)", created, len(payload.get("schemes", [])) - created)
    return created


# --------------------------------------------------------------------- queries


def list_schemes(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    category: str | None = None,
    state: str | None = None,
    q: str | None = None,
    is_active: bool | None = True,
) -> tuple[list[Scheme], int]:
    query = db.query(Scheme)
    if is_active is not None:
        query = query.filter(Scheme.is_active == is_active)
    if category:
        query = query.join(SchemeCategory).filter(
            or_(SchemeCategory.slug == category.lower(), SchemeCategory.name == category)
        )
    if state:
        query = query.join(SchemeCategory).filter(SchemeCategory.name == state)
    if q:
        like = f"%{q.lower()}%"
        query = query.filter(
            or_(
                Scheme.name.ilike(f"%{q}%"),
                Scheme.description.ilike(f"%{q}%"),
                Scheme.id.ilike(f"%{q}%"),
                Scheme.tags.ilike(like),
            )
        )
    total = query.count()
    items = (
        query.order_by(Scheme.name)
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return items, total


def get_scheme(db: Session, scheme_id: str) -> Scheme | None:
    return db.get(Scheme, scheme_id)


def list_categories(db: Session) -> list[dict]:
    rows = (
        db.query(SchemeCategory, db.query(Scheme).filter(Scheme.category_id == SchemeCategory.id).count())
        .order_by(SchemeCategory.name)
        .all()
    )
    return [
        {
            "id": cat.id,
            "name": cat.name,
            "slug": cat.slug,
            "icon": cat.icon,
            "description": cat.description,
            "scheme_count": count,
        }
        for cat, count in rows
    ]


def trending_schemes(db: Session, days: int = 7, limit: int = 10) -> list[dict]:
    """Most-viewed schemes from AnalyticsEvent(scheme_viewed) + view_count."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    events = db.query(AnalyticsEvent).filter(
        AnalyticsEvent.event_name == "scheme_viewed", AnalyticsEvent.created_at >= cutoff
    )
    counts: dict[str, int] = {}
    for event in events:
        scheme_id = (event.properties or {}).get("scheme_id")
        if scheme_id:
            counts[scheme_id] = counts.get(scheme_id, 0) + 1
    rows: list[dict] = []
    for scheme_id, views in counts.items():
        scheme = db.get(Scheme, scheme_id)
        if scheme:
            rows.append(
                {
                    "scheme_id": scheme.id,
                    "name": scheme.name,
                    "category": scheme.category.name if scheme.category else None,
                    "views_last_period": views,
                    "total_view_count": scheme.view_count,
                }
            )
    rows.sort(key=lambda r: (-r["views_last_period"], -r["total_view_count"]))
    if not rows:  # cold start: fall back to stored counters
        for scheme in (
            db.query(Scheme).filter(Scheme.is_active.is_(True)).order_by(Scheme.view_count.desc()).limit(limit)
        ):
            rows.append(
                {
                    "scheme_id": scheme.id,
                    "name": scheme.name,
                    "category": scheme.category.name if scheme.category else None,
                    "views_last_period": scheme.view_count,
                    "total_view_count": scheme.view_count,
                }
            )
    return rows[:limit]


def related_schemes(db: Session, scheme: Scheme, limit: int = 5) -> list[dict]:
    rows = (
        db.query(Scheme)
        .filter(Scheme.category_id == scheme.category_id, Scheme.id != scheme.id, Scheme.is_active.is_(True))
        .limit(limit)
        .all()
    )
    return [
        {"id": s.id, "name": s.name, "name_hi": s.name_hi, "category": s.category.name if s.category else None, "benefits": s.benefits}
        for s in rows
    ]


def active_scheme_dicts(db: Session) -> list[dict]:
    """All active schemes in ai_engine.check_eligibility shape."""
    return [s.eligibility_dict() for s in db.query(Scheme).filter(Scheme.is_active.is_(True)).all()]
