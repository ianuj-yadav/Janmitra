"""Text chunker used by the RAG ingestion pipeline.

Government scheme documents are split into overlapping word-token chunks
(default: 512 tokens per chunk, 50 tokens of overlap) so eligibility rules
that fall across a boundary are never lost. Token count is approximated by
whitespace-separated words (the standard cheap approximation, and what the
ingestion budget is specified against).
"""

from __future__ import annotations

CHUNK_SIZE = 512
CHUNK_OVERLAP = 50


def chunk_text(
    text: str,
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
) -> list[str]:
    """Split ``text`` into overlapping chunks of at most ``chunk_size`` words.

    Consecutive chunks share ``chunk_overlap`` trailing/leading words. Empty
    or whitespace-only input yields an empty list.
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must satisfy 0 <= overlap < chunk_size")

    words = text.split()
    if not words:
        return []

    chunks: list[str] = []
    step = chunk_size - chunk_overlap
    start = 0
    while True:
        piece = words[start : start + chunk_size]
        chunks.append(" ".join(piece))
        if start + chunk_size >= len(words):
            break
        start += step
    return chunks
