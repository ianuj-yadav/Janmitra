# Build from repo root:
#   docker build -f docker/backend.Dockerfile -t janmitra-backend .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=ai-engine

WORKDIR /app

# ai-engine first so its imports resolve; datasets feed seeding + RAG knowledge
COPY ai-engine/requirements.txt ai-engine/requirements.txt
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY ai-engine/ ai-engine/
COPY backend/ backend/
COPY datasets/ datasets/
COPY scripts/ scripts/

RUN mkdir -p backend/uploads

EXPOSE 8000
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
