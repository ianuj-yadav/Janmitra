"""Document OCR + field extraction.

Engine chain, tried in order:

1. **Tesseract** (``pytesseract`` + ``Pillow``) — offline OCR; skipped when
   the packages or a usable image are unavailable.
2. **Google Vision** — used when the ``google-cloud-vision`` package and
   ``GOOGLE_APPLICATION_CREDENTIALS`` are present.
3. **DemoOCR** — always-available fallback: text bytes (e.g. the bundled
   sample documents in ``datasets/sample_documents/``) are parsed with
   per-document-type regexes for names, IDs and dates.

Every engine produces ``{doc_type, fields, raw_text, confidence, engine}``;
``extract_document`` itself never raises.
"""

from __future__ import annotations

import os
import re
from io import BytesIO
from pathlib import Path

SUPPORTED_DOC_TYPES = (
    "aadhaar",
    "pan",
    "income_certificate",
    "caste_certificate",
    "land_record",
)

DEMO_CONFIDENCE = 0.72

# field name -> label variants found on the physical documents
_FIELD_LABELS: dict[str, dict[str, tuple[str, ...]]] = {
    "aadhaar": {
        "name": ("Name",),
        "dob": ("DOB", "Date of Birth"),
        "gender": ("Gender",),
        "aadhaar_number": ("Aadhaar Number", "Aadhaar No", "Aadhaar"),
        "address": ("Address",),
    },
    "pan": {
        "name": ("Name",),
        "fathers_name": ("Father's Name", "Fathers Name", "Father Name"),
        "dob": ("Date of Birth", "DOB"),
        "pan_number": ("PAN Number", "PAN No", "PAN"),
    },
    "income_certificate": {
        "certificate_number": ("Certificate No", "Certificate Number"),
        "name": ("Name",),
        "annual_income": ("Annual Income",),
        "issuing_authority": ("Issuing Authority", "Authority"),
        "issue_date": ("Issue Date",),
        "valid_until": ("Valid Until", "Valid Till", "Valid Upto"),
    },
    "caste_certificate": {
        "certificate_number": ("Certificate No", "Certificate Number"),
        "name": ("Name",),
        "caste": ("Caste",),
        "category": ("Category",),
        "issuing_authority": ("Issuing Authority", "Authority"),
        "issue_date": ("Issue Date",),
    },
    "land_record": {
        "khasra_number": ("Khasra No", "Khasra Number", "Khasra"),
        "khatauni_number": ("Khatauni No", "Khatauni Number", "Khatauni"),
        "owner": ("Owner Name", "Owner"),
        "area": ("Area",),
        "village": ("Village",),
        "tehsil": ("Tehsil",),
        "district": ("District",),
        "record_date": ("Record Date",),
    },
}

_TWELVE_DIGITS = re.compile(r"^\d{4}\s?\d{4}\s?\d{4}$")
_KEYWORD_TO_DOC_TYPE = (
    ("aadhaar", "aadhaar"),
    ("aadhar", "aadhaar"),
    ("pan", "pan"),
    ("income", "income_certificate"),
    ("caste", "caste_certificate"),
    ("land", "land_record"),
)


def parse_fields(text: str, doc_type: str) -> dict:
    """Extract ``Field: value`` pairs for ``doc_type`` from ``text``."""
    fields: dict[str, str] = {}
    specs = _FIELD_LABELS.get(doc_type, {"name": ("Name",)})
    for field_name, labels in specs.items():
        for label in labels:
            pattern = re.compile(
                rf"^\s*{re.escape(label)}\s*:\s*(.+?)\s*$",
                re.IGNORECASE | re.MULTILINE,
            )
            match = pattern.search(text or "")
            if match and match.group(1).strip():
                fields[field_name] = match.group(1).strip()
                break
    if "aadhaar_number" in fields and _TWELVE_DIGITS.match(fields["aadhaar_number"]):
        digits = re.sub(r"\s", "", fields["aadhaar_number"])
        fields["aadhaar_number"] = f"XXXX XXXX {digits[-4:]}"  # mask stored PII
    return fields


def sample_documents_dir() -> Path | None:
    """Locate the bundled sample documents directory, if present."""
    candidates: list[Path] = []
    env_dir = os.environ.get("AI_ENGINE_SAMPLES_DIR")
    if env_dir:
        candidates.append(Path(env_dir))
    here = Path(__file__).resolve()
    candidates.append(here.parents[2] / "datasets" / "sample_documents")  # ai-engine/datasets/...
    candidates.append(here.parents[3] / "datasets" / "sample_documents")  # <repo>/datasets/...
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return None


def _guess_doc_type(filename: str) -> str:
    lowered = (filename or "").lower()
    for keyword, doc_type in _KEYWORD_TO_DOC_TYPE:
        if keyword in lowered:
            return doc_type
    return "other"


class _TesseractEngine:
    name = "tesseract"
    confidence = 0.85

    def extract_text(self, data: bytes) -> str:
        import pytesseract  # guarded optional import
        from PIL import Image  # guarded optional import

        image = Image.open(BytesIO(data))
        text = pytesseract.image_to_string(image, lang="eng")
        if not text or not text.strip():
            raise ValueError("tesseract produced no text")
        return text


class _GoogleVisionEngine:
    name = "google-vision"
    confidence = 0.9

    def extract_text(self, data: bytes) -> str:
        if not os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"):
            raise RuntimeError("Google Vision credentials not configured")
        from google.cloud import vision  # guarded optional import

        client = vision.ImageAnnotatorClient()
        image = vision.Image(content=data)
        response = client.document_text_detection(image=image)
        text = response.full_text_annotation.text
        if not text or not text.strip():
            raise ValueError("google vision produced no text")
        return text


class DemoOCR:
    """Offline demo engine: parse text patterns from bytes or bundled samples."""

    name = "demo"

    def extract_text(self, data: bytes, filename: str, doc_type: str) -> str:
        if data:
            try:
                decoded = data.decode("utf-8")
                if decoded.strip():
                    return decoded
            except UnicodeDecodeError:
                pass
        sample_dir = sample_documents_dir()
        if sample_dir is not None:
            for candidate in (Path(filename or "").name, f"sample_{doc_type}.txt"):
                if candidate:
                    path = sample_dir / candidate
                    if path.is_file():
                        return path.read_text(encoding="utf-8")
        return ""


def extract_document(data: bytes, filename: str, doc_type: str) -> dict:
    """OCR ``data`` and extract fields; never raises, always returns a dict."""
    data = data or b""
    doc_type = (doc_type or "").strip().lower() or _guess_doc_type(filename)

    raw_text = ""
    engine_name = "demo"
    confidence = DEMO_CONFIDENCE

    for engine in (_TesseractEngine(), _GoogleVisionEngine()):
        try:
            raw_text = engine.extract_text(data)
            engine_name = engine.name
            confidence = engine.confidence
            break
        except Exception:
            continue

    if not raw_text:
        raw_text = DemoOCR().extract_text(data, filename, doc_type)

    return {
        "doc_type": doc_type,
        "fields": parse_fields(raw_text, doc_type),
        "raw_text": raw_text,
        "confidence": confidence,
        "engine": engine_name,
    }
