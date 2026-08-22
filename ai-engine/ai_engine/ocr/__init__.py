"""OCR package: document text extraction and field parsing."""

from ai_engine.ocr.extractor import (
    SUPPORTED_DOC_TYPES,
    DemoOCR,
    extract_document,
    parse_fields,
    sample_documents_dir,
)

__all__ = [
    "SUPPORTED_DOC_TYPES",
    "DemoOCR",
    "extract_document",
    "parse_fields",
    "sample_documents_dir",
]
