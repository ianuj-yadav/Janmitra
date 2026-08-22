"""Document routes: upload + OCR, list, detail, status, delete."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.middleware.rate_limit import rate_limit
from app.models import Document, User
from app.services import analytics_service, document_service

router = APIRouter(prefix="/documents", tags=["documents"])


def _get_owned(db: Session, user: User, document_id: str) -> Document:
    document = db.get(Document, document_id)
    if document is None or document.user_id != user.id or document.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


@router.post("/upload", status_code=201, dependencies=[Depends(rate_limit("upload"))])
async def upload(
    file: UploadFile = File(...),
    doc_type: str = Form(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="Empty file")
    try:
        document = document_service.save_upload(
            db, user, file.filename or "upload", file.content_type or "application/octet-stream", data, doc_type
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    analytics_service.log_event(
        db, "document_uploaded", user_id=user.id, properties={"doc_type": document.doc_type}
    )
    return document_service.document_out(document, include_text=False)


@router.get("")
@router.get("/")
def list_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    rows = db.query(Document).filter(Document.user_id == user.id, Document.deleted_at.is_(None)).all()
    return {
        "items": [document_service.document_out(d) for d in rows],
        "total": len(rows),
    }


@router.get("/{document_id}/status")
def document_status(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    document = _get_owned(db, user, document_id)
    return {
        "id": document.id,
        "status": document.status,
        "doc_type": document.doc_type,
        "file_name": document.file_name,
        "ocr_engine": document.ocr_engine,
        "confidence": document.ocr_confidence,
    }


@router.get("/{document_id}")
def document_detail(
    document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    document = _get_owned(db, user, document_id)
    return document_service.document_out(document, include_text=True)


@router.delete("/{document_id}")
def delete_document(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    document = _get_owned(db, user, document_id)
    document.deleted_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return {"message": "Document deleted", "id": document.id}
