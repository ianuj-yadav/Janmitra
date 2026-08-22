"""Scheme routes: list/filter/detail/categories/trending/recommended/related."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.middleware.rate_limit import rate_limit
from app.models import Scheme, User
from app.services import analytics_service, eligibility_service, scheme_service
from app.services.ai_provider import AIEngineUnavailable

router = APIRouter(prefix="/schemes", tags=["schemes"])


def _paginate(items: list, total: int, page: int, page_size: int) -> dict:
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size if page_size else 0,
    }


@router.get("")
@router.get("/")
def list_schemes(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    category: str | None = None,
    state: str | None = None,
    q: str | None = None,
    is_active: bool | None = True,
    db: Session = Depends(get_db),
) -> dict:
    rows, total = scheme_service.list_schemes(db, page, page_size, category, state, q, is_active)
    if q:
        analytics_service.log_event(db, "scheme_search", properties={"q": q, "results": total})
    return _paginate([s.to_dict() for s in rows], total, page, page_size)


@router.get("/categories")
def categories(db: Session = Depends(get_db)) -> dict:
    return {"items": scheme_service.list_categories(db)}


@router.get("/trending")
def trending(
    days: int = Query(7, ge=1, le=90),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> dict:
    return {"period_days": days, "items": scheme_service.trending_schemes(db, days=days, limit=limit)}


@router.get("/recommended")
def recommended(
    limit: int = Query(10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = user.profile_dict()
    if not any(profile.get(k) not in (None, False, "") for k in ("age", "gender", "annual_income", "occupation", "state", "category", "is_farmer", "is_student")):
        raise HTTPException(status_code=400, detail="Complete your profile first (POST /users/me/profile)")
    try:
        evaluation = eligibility_service.evaluate_profile(db, profile, user=user)
    except AIEngineUnavailable:
        raise HTTPException(status_code=503, detail="AI engine unavailable")
    results = [r for r in evaluation["results"] if r.get("eligible")][:limit]
    if not results:
        results = evaluation["results"][:limit]
    analytics_service.log_event(
        db,
        "eligibility_check",
        user_id=user.id,
        properties={"schemes_evaluated": evaluation["schemes_evaluated"], "eligible": evaluation["eligible_count"]},
    )
    return {
        "items": [
            {
                "scheme_id": r["scheme_id"],
                "name": r["scheme_name"],
                "eligible": r["eligible"],
                "match_score": r["match_score"],
                "reasons": r["reasons"],
                "missing_documents": r["missing_documents"],
                "benefits": r["benefits"],
                "apply_url": r["apply_url"],
                "deadline": r["deadline"],
            }
            for r in results
        ],
        "eligible_count": evaluation["eligible_count"],
    }


@router.get("/{scheme_id}")
def scheme_detail(scheme_id: str, db: Session = Depends(get_db)) -> dict:
    scheme = scheme_service.get_scheme(db, scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail=f"Scheme '{scheme_id}' not found")
    scheme.view_count += 1
    db.commit()
    analytics_service.log_event(db, "scheme_viewed", properties={"scheme_id": scheme.id})
    data = scheme.to_dict()
    data["related"] = scheme_service.related_schemes(db, scheme)
    return data


@router.get("/{scheme_id}/related")
def scheme_related(scheme_id: str, db: Session = Depends(get_db)) -> dict:
    scheme = scheme_service.get_scheme(db, scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail=f"Scheme '{scheme_id}' not found")
    return {"items": scheme_service.related_schemes(db, scheme)}
