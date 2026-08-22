"""Document service: uploads, OCR extraction, scheme completeness check."""

from __future__ import annotations

import logging
import re
import uuid
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Document, Scheme, User
from app.services import ai_provider

logger = logging.getLogger("janmitra.documents")

# doc_type (API/OCR) -> canonical display name used in scheme "documents" lists.
DOC_TYPE_NAMES = {
    "aadhaar": "Aadhaar Card",
    "pan": "PAN Card",
    "income_certificate": "Income Certificate",
    "caste_certificate": "Caste Certificate",
    "land_record": "Land Record",
    "domicile_certificate": "Domicile Certificate",
    "ration_card": "Ration Card",
    "bank_passbook": "Bank Passbook",
    "voter_id": "Voter ID",
    "driving_license": "Driving License",
    "other": "Other",
}

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
_SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]+")


def _safe_filename(name: str) -> str:
    cleaned = _SAFE_NAME.sub("_", name or "upload")[:120]
    return f"{uuid.uuid4().hex[:8]}_{cleaned or 'upload'}"


def owned_doc_types(db: Session, user: User) -> set[str]:
    rows = db.query(Document.doc_type).filter(Document.user_id == user.id, Document.deleted_at.is_(None))
    return {row[0] for row in rows}


def completeness_check(db: Session, user: User, doc_type: str) -> list[dict]:
    """For schemes that require this doc type, list remaining missing docs."""
    display = DOC_TYPE_NAMES.get(doc_type, doc_type.replace("_", " ").title())
    schemes = db.query(Scheme).filter(Scheme.is_active.is_(True), Scheme.documents.ilike(f"%{display}%")).all()
    owned = {DOC_TYPE_NAMES.get(t, t) for t in owned_doc_types(db, user)} | {doc_type}
    out = []
    for scheme in schemes[:20]:
        required = [d for d in (scheme.documents or []) if d not in owned]
        out.append(
            {
                "scheme_id": scheme.id,
                "scheme_name": scheme.name,
                "required": scheme.documents or [],
                "still_missing": required,
                "complete": not required,
            }
        )
    return out


def save_upload(db: Session, user: User, filename: str, mime_type: str, data: bytes, doc_type: str) -> Document:
    """Persist file under backend/uploads, run OCR, store fields + completeness."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("file exceeds 10 MB limit")
    doc_type = (doc_type or "other").strip().lower()
    if doc_type not in DOC_TYPE_NAMES:
        raise ValueError(f"unsupported doc_type: {doc_type}")

    upload_dir = Path(get_settings().upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    stored_name = _safe_filename(filename)
    file_path = upload_dir / stored_name
    file_path.write_bytes(data)

    try:
        extraction = ai_provider.extract_document(data, filename, doc_type)
    except Exception as exc:  # extraction never raises in ai_engine, but be safe
        logger.warning("OCR failed for %s: %s", stored_name, exc)
        extraction = {"doc_type": doc_type, "fields": {}, "raw_text": "", "confidence": 0.0, "engine": "none"}

    document = Document(
        user_id=user.id,
        doc_type=doc_type,
        file_name=filename,
        file_path=str(file_path),
        file_size=len(data),
        mime_type=mime_type,
        status="completed" if extraction.get("fields") else "completed_no_fields",
        extracted_fields=extraction.get("fields") or {},
        raw_text=extraction.get("raw_text"),
        ocr_confidence=extraction.get("confidence"),
        ocr_engine=extraction.get("engine"),
        completeness={"schemes": completeness_check(db, user, doc_type)},
    )
    db.add(document)
    db.commit()
    return document


def document_out(document: Document, include_text: bool = False) -> dict:
    data = {
        "id": document.id,
        "doc_type": document.doc_type,
        "file_name": document.file_name,
        "file_size": document.file_size,
        "mime_type": document.mime_type,
        "status": document.status,
        "fields": document.extracted_fields or {},
        "confidence": document.ocr_confidence,
        "engine": document.ocr_engine,
        "completeness": document.completeness or {},
        "is_verified": document.is_verified,
        "uploaded_at": document.created_at.isoformat() + "Z" if document.created_at else None,
    }
    if include_text:
        data["raw_text"] = (document.raw_text or "")[:4000]
    return data
