# vector-db

Vector store configuration for JanMitra AI.

## Current setup (MVP)

The RAG pipeline in `ai-engine/ai_engine/rag/` uses an **in-process cosine-similarity
store** (numpy) with the zero-dependency `hashing-384` embedder by default, so the
whole stack runs offline with no model downloads.

## Production path (pgvector)

The backend container ships `pgvector/pgvector:pg16` (see root `docker-compose.yml`).
To move retrieval into Postgres:

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE knowledge_chunks (
    id         BIGSERIAL PRIMARY KEY,
    doc_id     TEXT NOT NULL,
    chunk      TEXT NOT NULL,
    metadata   JSONB DEFAULT '{}',
    embedding  vector(384) NOT NULL
);

CREATE INDEX ON knowledge_chunks
    USING hnsw (embedding vector_cosine_ops);
```

Then point the retriever at the database (see `docs/05_Database_Design.md` for the
full schema and `docs/09_AI_Documentation.md` for the embedding strategy — swap the
hashing embedder for `paraphrase-multilingual-MiniLM-L12-v2`, also 384 dimensions).

## Development alternative

FAISS indexes can be persisted under `ai-engine/.cache/` for fast local
experimentation; pgvector is the production target.
