"""JanMitra AI FastAPI application entry point.

Run (repo root):
    PYTHONPATH=ai-engine python -m uvicorn backend.app.main:app --port 8000

``ai-engine/`` is added to sys.path here as well, so the plain
``uvicorn backend.app.main:app`` invocation also works. Tables are created on
startup and the scheme catalog + RAG knowledge base are seeded when empty. RAG
ingestion runs on the zero-dependency hashing embedder by default
(``RAG_EMBEDDER=hashing``) so startup never blocks on a sentence-transformers
model download.
"""

from __future__ import annotations

import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# Path bootstrap BEFORE any app.* import:
#  - backend/  -> so this module's absolute `from app...` imports resolve even
#    when loaded as `backend.app.main` (uvicorn / pytest from the repo root).
#  - ai-engine/ -> so the bundled AI engine is importable without PYTHONPATH.
_THIS_FILE = Path(__file__).resolve()
_BACKEND_ROOT = _THIS_FILE.parents[1]
_REPO_ROOT = _THIS_FILE.parents[2]
_AI_ENGINE = _REPO_ROOT / "ai-engine"
for _extra in (_BACKEND_ROOT, _AI_ENGINE):
    if _extra.is_dir() and str(_extra) not in sys.path:
        sys.path.insert(0, str(_extra))

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.database import SessionLocal, check_database, create_all
from app.middleware.http import RequestLoggingMiddleware, SecurityHeadersMiddleware
from app.models import Scheme
from app.routes import ALL_ROUTERS
from app.routes.health import health as _health
from app.services import ai_provider, scheme_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("janmitra.app")

settings = get_settings()


def _startup() -> None:
    """Create tables, seed the catalog, and index the RAG knowledge base."""
    create_all()
    logger.info("database ready (%s)", settings.DATABASE_URL.split("://")[0])

    db = SessionLocal()
    try:
        seeded = scheme_service.seed_schemes(db)
        total_schemes = db.query(Scheme).count()
        logger.info("scheme catalog: %d newly seeded (%d total)", seeded, total_schemes)

        if ai_provider.AI_AVAILABLE:
            try:
                kb_docs = ai_provider.ingest_knowledge()
                for scheme in db.query(Scheme).all():
                    ai_provider.ingest_scheme_doc(scheme.to_dict())
                logger.info("RAG ingested: %d knowledge docs + %d schemes", kb_docs, total_schemes)
            except Exception as exc:
                logger.warning("RAG ingestion skipped: %s", exc)
        else:
            logger.warning("ai_engine missing: AI endpoints will return 503")
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _startup()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="AI assistant for Indian government schemes (JanMitra AI).",
    docs_url="/docs",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

for router in ALL_ROUTERS:
    app.include_router(router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["health"])
def health_root() -> dict:
    return _health()


@app.get("/", tags=["health"])
def root() -> dict:
    return {
        "service": settings.APP_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "api": settings.API_V1_PREFIX,
        "ai_engine": ai_provider.AI_AVAILABLE,
        "database": check_database(),
    }


# Prometheus metrics (mounted only when the optional client is installed).
try:  # pragma: no cover - optional dependency
    from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

    @app.get("/metrics", tags=["ops"])
    def metrics() -> Response:
        return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)

    logger.info("prometheus_client detected: /metrics mounted")
except Exception:  # pragma: no cover
    logger.info("prometheus_client not installed: /metrics disabled")


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, dict) else {"message": str(exc.detail)}
    code = detail.pop("code", None) or _code_for(exc.status_code)
    payload = {"success": False, "error": {"code": code, **detail}}
    return JSONResponse(status_code=exc.status_code, content=payload, headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "success": False,
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid request payload",
                "details": exc.errors()[:10],
            },
        },
    )


def _code_for(status_code: int) -> str:
    return {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        409: "CONFLICT",
        413: "PAYLOAD_TOO_LARGE",
        422: "VALIDATION_ERROR",
        429: "RATE_LIMITED",
        503: "SERVICE_UNAVAILABLE",
    }.get(status_code, "INTERNAL_ERROR")
