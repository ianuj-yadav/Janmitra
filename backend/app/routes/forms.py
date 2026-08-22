"""Form assistant routes: scheme application forms filled step by step.

Flow: ``POST /ai/forms/{scheme_id}/start`` returns the deterministic question
set; answers are merged with ``POST /ai/forms/{form_id}/answers`` until every
required question is filled; ``POST /ai/forms/{form_id}/submit`` generates the
formal application letter + document checklist. Auth is optional — anonymous
sessions simply are not linked to a user.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_optional_user
from app.models import FormSession, Scheme, User
from app.models.models import _now
from app.schemas import FormAnswersIn
from app.services import ai_provider
from app.services.ai_provider import AIEngineUnavailable

router = APIRouter(prefix="/ai/forms", tags=["forms"])


def _load_scheme(db: Session, scheme_id: str) -> Scheme:
    scheme = db.get(Scheme, scheme_id)
    if scheme is None or not scheme.is_active:
        raise HTTPException(status_code=404, detail="Scheme not found")
    return scheme


def _load_form(db: Session, form_id: str, user: User | None) -> FormSession:
    form = db.get(FormSession, form_id)
    if form is None:
        raise HTTPException(status_code=404, detail="Form session not found")
    if form.user_id is not None and (user is None or user.id != form.user_id):
        raise HTTPException(status_code=403, detail="This form belongs to another user")
    return form


def _questions(scheme: Scheme) -> list[dict]:
    try:
        return ai_provider.build_form_questions(scheme.to_dict())
    except AIEngineUnavailable:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "AI_UNAVAILABLE",
                "message": "The AI engine is not available on this server. Start with ai-engine/ on sys.path.",
            },
        )


def _missing_questions(questions: list[dict], answers: dict) -> list[str]:
    return [
        q["id"]
        for q in questions
        if q.get("required") and str(answers.get(q["id"], "")).strip() in ("", "False", "false")
    ]


@router.post("/{scheme_id}/start", status_code=201)
def start_form(
    scheme_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    scheme = _load_scheme(db, scheme_id)
    questions = _questions(scheme)
    form = FormSession(scheme_id=scheme.id, user_id=user.id if user else None, answers={})
    db.add(form)
    db.commit()
    return {
        "form_id": form.id,
        "scheme_id": scheme.id,
        "scheme_name": scheme.name,
        "questions": questions,
        "answered": {},
    }


@router.post("/{form_id}/answers")
def save_answers(
    form_id: str,
    payload: FormAnswersIn,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    form = _load_form(db, form_id, user)
    if form.status == "submitted":
        raise HTTPException(status_code=409, detail="Form already submitted")
    questions = _questions(_load_scheme(db, form.scheme_id))

    merged = dict(form.answers or {})
    merged.update({str(k): v for k, v in (payload.answers or {}).items()})
    form.answers = merged
    db.commit()

    missing = _missing_questions(questions, merged)
    return {
        "form_id": form.id,
        "answered": merged,
        "missing": missing,
        "complete": not missing,
    }


@router.post("/{form_id}/submit")
def submit_form(
    form_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    form = _load_form(db, form_id, user)
    if form.status == "submitted":
        raise HTTPException(status_code=409, detail="Form already submitted")
    scheme = _load_scheme(db, form.scheme_id)
    questions = _questions(scheme)

    missing = _missing_questions(questions, form.answers or {})
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Form incomplete; missing required answers: {', '.join(missing)}",
        )

    try:
        application = ai_provider.generate_form_application(form.answers, scheme.to_dict())
    except AIEngineUnavailable:
        raise HTTPException(status_code=503, detail="AI engine unavailable")

    form.status = "submitted"
    form.submitted_at = _now()
    db.commit()

    return {
        "form_id": form.id,
        "scheme_name": scheme.name,
        "application": application,
        "checklist": scheme.documents or [],
    }


@router.get("/{form_id}")
def get_form(
    form_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> dict:
    form = _load_form(db, form_id, user)
    scheme = _load_scheme(db, form.scheme_id)
    questions = _questions(scheme)
    answers = form.answers or {}
    missing = _missing_questions(questions, answers)
    return {
        "form_id": form.id,
        "scheme_id": form.scheme_id,
        "scheme_name": scheme.name,
        "user_id": form.user_id,
        "status": form.status,
        "answered": answers,
        "missing": missing,
        "complete": not missing,
        "questions": questions,
        "created_at": form.created_at.isoformat() + "Z" if form.created_at else None,
    }
