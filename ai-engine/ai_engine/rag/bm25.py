"""Pure-Python BM25Okapi-style lexical scorer (no external dependencies).

Implements the classic Okapi BM25 ranking function with the rank_bm25-style
IDF epsilon handling: terms appearing in more than half of the documents get
a negative IDF, which is replaced by ``epsilon * average_idf`` so they cannot
subtract relevance. Also provides Reciprocal Rank Fusion (RRF, k=60) for
combining BM25 and cosine rankings into one hybrid ordering.
"""

from __future__ import annotations

import math
import re

_TOKEN = re.compile(r"[a-z0-9\u0900-\u097f]+")

RRF_K = 60  # standard Reciprocal Rank Fusion constant


def tokenize(text: str) -> list[str]:
    """Lowercase word tokens (latin, digits and Devanagari ranges)."""
    return _TOKEN.findall(str(text or "").lower())


class BM25Okapi:
    """Okapi BM25 over a pre-tokenized corpus (``list[list[str]]``)."""

    def __init__(
        self,
        corpus: list[list[str]],
        k1: float = 1.5,
        b: float = 0.75,
        epsilon: float = 0.25,
    ) -> None:
        self.k1 = k1
        self.b = b
        self.epsilon = epsilon
        self.corpus_size = len(corpus)
        self.doc_len = [len(doc) for doc in corpus]
        self.avgdl = (sum(self.doc_len) / self.corpus_size) if self.corpus_size else 0.0

        self.doc_freqs: list[dict[str, int]] = []
        nd: dict[str, int] = {}
        for doc in corpus:
            freq: dict[str, int] = {}
            for token in doc:
                freq[token] = freq.get(token, 0) + 1
            self.doc_freqs.append(freq)
            for token in freq:
                nd[token] = nd.get(token, 0) + 1
        self.idf = self._calc_idf(nd)

    def _calc_idf(self, nd: dict[str, int]) -> dict[str, float]:
        idf_sum = 0.0
        negative: list[str] = []
        idf: dict[str, float] = {}
        for token, df in nd.items():
            value = math.log(self.corpus_size - df + 0.5) - math.log(df + 0.5)
            idf[token] = value
            idf_sum += value
            if value < 0:
                negative.append(token)
        if negative:
            average_idf = idf_sum / len(nd) if nd else 0.0
            eps = self.epsilon * average_idf
            for token in negative:
                idf[token] = eps
        return idf

    def get_scores(self, query: list[str]) -> list[float]:
        """BM25 score of every corpus document against ``query`` tokens."""
        scores = [0.0] * self.corpus_size
        for token in query:
            idf = self.idf.get(token)
            if idf is None:
                continue  # token unseen in the corpus
            for index in range(self.corpus_size):
                freq = self.doc_freqs[index].get(token, 0)
                if not freq:
                    continue
                denom = freq + self.k1 * (
                    1.0 - self.b + self.b * self.doc_len[index] / (self.avgdl or 1.0)
                )
                scores[index] += idf * freq * (self.k1 + 1.0) / denom
        return scores


def rrf_fuse(*rankings: list[int], k: int = RRF_K) -> dict[int, float]:
    """Reciprocal Rank Fusion over 0-based candidate-index rankings.

    Each ``ranking`` lists candidate indices best-first. Every candidate gains
    ``1 / (k + rank + 1)`` per ranking (rank 0 best), so candidates that
    appear near the top of BOTH rankings dominate. Returns
    ``{candidate_index: fused_score}``.
    """
    fused: dict[int, float] = {}
    for ranking in rankings:
        for position, candidate in enumerate(ranking):
            fused[candidate] = fused.get(candidate, 0.0) + 1.0 / (k + position + 1)
    return fused
