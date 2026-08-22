# JanMitra AI — Database Design

**Document:** 05_Database_Design
**Version:** 1.0
**Last Updated:** 2026-08-21
**Database:** PostgreSQL 16 with pgvector extension
**ORM:** SQLAlchemy 2.x (async) | **Migrations:** Alembic

---

## Table of Contents

1. [Overview](#1-overview)
2. [Entity Relationship Diagram](#2-entity-relationship-diagram)
3. [Table Definitions](#3-table-definitions)
4. [Relationships Summary](#4-relationships-summary)
5. [Indexes](#5-indexes)
6. [pgVector Schema](#6-pgvector-schema)
7. [Complete DDL Script](#7-complete-ddl-script)
8. [Alembic Migrations](#8-alembic-migrations)

---

## 1. Overview

JanMitra AI uses **PostgreSQL 16** as the primary datastore, extended with **pgvector** for embedding storage and similarity search (RAG over 1,500+ government schemes), and **Redis** for caching, rate limiting, and task queues (Redis schema is out of scope for this document).

Design principles:

- All primary keys are UUIDs (`gen_random_uuid()`) to support distributed generation and prevent enumeration.
- All timestamps are `TIMESTAMPTZ` stored in UTC (server-side `Asia/Kolkata` presentation).
- Soft deletes via `is_active` / `deleted_at` flags on citizen-facing tables.
- Sensitive fields (Aadhaar-linked data, income) are stored encrypted at rest via application-level envelope encryption (AES-256-GCM); columns marked `ENCRYPTED` below hold ciphertext.
- Roles are modeled as a PostgreSQL ENUM (`user_role`) on the shared `users` table rather than a separate `admins` table — a single identity table with `role IN ('citizen','officer','admin','super_admin')`.
- Knowledge base chunking uses `vector(384)` embeddings (e.g., `paraphrase-multilingual-MiniLM` / Gemini embedding output) with an HNSW index for ANN retrieval.

### Enums

```sql
CREATE TYPE user_role AS ENUM ('citizen', 'officer', 'admin', 'super_admin');
CREATE TYPE gender AS ENUM ('male', 'female', 'other', 'undisclosed');
CREATE TYPE document_type AS ENUM ('aadhaar', 'pan', 'income_certificate', 'caste_certificate',
                                   'domicile_certificate', 'ration_card', 'driving_license',
                                   'passport', 'voter_id', 'bank_passbook', 'other');
CREATE TYPE ocr_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'needs_review');
CREATE TYPE chat_role AS ENUM ('user', 'assistant', 'system', 'tool');
CREATE TYPE eligibility_status AS ENUM ('eligible', 'not_eligible', 'potentially_eligible', 'documents_required');
CREATE TYPE criterion_operator AS ENUM ('eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'in', 'not_in', 'between', 'contains');
CREATE TYPE notification_channel AS ENUM ('in_app', 'push', 'sms', 'email', 'whatsapp');
CREATE TYPE notification_type AS ENUM ('scheme_update', 'deadline_alert', 'application_status',
                                        'eligibility_match', 'system', 'announcement');
CREATE TYPE feedback_type AS ENUM ('chat_response', 'recommendation', 'ocr_result', 'eligibility_result', 'general');
CREATE TYPE audit_action AS ENUM ('create', 'read', 'update', 'delete', 'login', 'logout',
                                  'export', 'permission_change', 'ai_query');
```

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_DOCUMENTS : uploads
    USERS ||--o{ CHAT_SESSIONS : owns
    USERS ||--o{ ELIGIBILITY_CHECKS : requests
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ FEEDBACK : submits
    USERS ||--o{ ANALYTICS_EVENTS : generates
    USERS ||--o{ AUDIT_LOGS : performs
    USERS ||--o{ EXTRACTED_DOCUMENT_DATA : "owns extracted data"

    SCHEME_CATEGORIES ||--o{ SCHEMES : classifies
    SCHEMES ||--o{ SCHEME_ELIGIBILITY_CRITERIA : defines
    SCHEMES ||--o{ ELIGIBILITY_RESULTS : evaluated_for
    SCHEMES ||--o{ FEEDBACK : rated_in

    DOCUMENTS ||--o{ USER_DOCUMENTS : "type of"
    USER_DOCUMENTS ||--o| EXTRACTED_DOCUMENT_DATA : "yields"

    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains

    ELIGIBILITY_CHECKS ||--o{ ELIGIBILITY_RESULTS : produces

    KNOWLEDGE_DOCUMENTS ||--o{ KNOWLEDGE_CHUNKS : "chunked into"

    USERS {
        uuid id PK
        varchar phone UK
        varchar email UK
        varchar aadhaar_hash UK
        user_role role
        varchar preferred_language
        boolean is_active
        timestamptz created_at
    }

    SCHEMES {
        uuid id PK
        varchar scheme_code UK
        varchar name
        uuid category_id FK
        varchar department
        numeric benefit_amount
        boolean is_active
        integer view_count
    }

    SCHEME_CATEGORIES {
        uuid id PK
        varchar name
        varchar slug UK
    }

    SCHEME_ELIGIBILITY_CRITERIA {
        uuid id PK
        uuid scheme_id FK
        varchar criterion_key
        criterion_operator operator
        jsonb criterion_value
    }

    DOCUMENTS {
        uuid id PK
        document_type type
        varchar name
    }

    USER_DOCUMENTS {
        uuid id PK
        uuid user_id FK
        uuid document_id FK
        varchar file_path
        ocr_status status
        varchar file_hash
    }

    EXTRACTED_DOCUMENT_DATA {
        uuid id PK
        uuid user_document_id FK
        uuid user_id FK
        jsonb fields
        numeric confidence_score
    }

    CHAT_SESSIONS {
        uuid id PK
        uuid user_id FK
        varchar title
        varchar language
        boolean is_active
    }

    CHAT_MESSAGES {
        uuid id PK
        uuid session_id FK
        chat_role role
        text content
        jsonb sources
        uuid feedback_id FK
    }

    ELIGIBILITY_CHECKS {
        uuid id PK
        uuid user_id FK
        jsonb user_profile_snapshot
        integer schemes_evaluated
    }

    ELIGIBILITY_RESULTS {
        uuid id PK
        uuid check_id FK
        uuid scheme_id FK
        eligibility_status status
        numeric match_score
        jsonb missing_criteria
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        notification_type type
        notification_channel channel
        boolean is_read
    }

    FEEDBACK {
        uuid id PK
        uuid user_id FK
        uuid scheme_id FK
        feedback_type type
        smallint rating
    }

    ANALYTICS_EVENTS {
        uuid id PK
        uuid user_id FK
        varchar event_name
        jsonb properties
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        varchar entity_type
        uuid entity_id
        audit_action action
        jsonb old_values
        jsonb new_values
    }

    KNOWLEDGE_DOCUMENTS {
        uuid id PK
        varchar title
        varchar source_url
        uuid scheme_id FK
        varchar content_hash
    }

    KNOWLEDGE_CHUNKS {
        uuid id PK
        uuid document_id FK
        text chunk_text
        vector embedding
        integer chunk_index
        varchar language
    }
```

---

## 3. Table Definitions

### 3.1 `users`

Single identity table for citizens, officers, and admins (role-based; no separate `admins` table).

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| phone | VARCHAR(15) | UNIQUE, NOT NULL | | E.164 format, e.g. `+919876543210`; primary login identifier |
| email | VARCHAR(255) | UNIQUE, NULL | | |
| password_hash | VARCHAR(255) | NULL | | Argon2id; NULL for OTP-only accounts |
| full_name | VARCHAR(200) | NOT NULL | | |
| role | `user_role` | NOT NULL | `'citizen'` | |
| date_of_birth | DATE | NULL | | |
| gender | `gender` | NULL | | |
| aadhaar_hash | VARCHAR(64) | UNIQUE, NULL | | SHA-256 of Aadhaar number (never store raw) |
| aadhaar_encrypted | BYTEA | NULL | | ENCRYPTED — masked Aadhaar for verified flows |
| state | VARCHAR(100) | NULL | | |
| district | VARCHAR(100) | NULL | | |
| annual_income_inr | NUMERIC(12,2) | NULL | | ENCRYPTED at application layer |
| caste_category | VARCHAR(50) | NULL | | GEN/EWS/OBC/SC/ST |
| occupation | VARCHAR(150) | NULL | | |
| preferred_language | VARCHAR(10) | NOT NULL | `'hi'` | ISO 639-1; one of 10 Indic languages or `en` |
| is_phone_verified | BOOLEAN | NOT NULL | `false` | |
| is_active | BOOLEAN | NOT NULL | `true` | Soft delete |
| last_login_at | TIMESTAMPTZ | NULL | | |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| updated_at | TIMESTAMPTZ | NOT NULL | `now()` | |

### 3.2 `schemes`

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| scheme_code | VARCHAR(50) | UNIQUE, NOT NULL | | e.g. `PM-KISAN`, `AY-B` |
| name | VARCHAR(300) | NOT NULL | | |
| name_local | JSONB | NOT NULL DEFAULT `'{}'` | | Localized names: `{"hi": "...", "ta": "..."}` |
| description | TEXT | NOT NULL | | |
| category_id | UUID | FK → scheme_categories(id), NOT NULL | | |
| department | VARCHAR(200) | NOT NULL | | Issuing ministry/department |
| state_scope | VARCHAR(100) | NOT NULL | `'central'` | `central` or state name |
| benefit_type | VARCHAR(50) | NOT NULL | | `cash` / `in_kind` / `subsidy` / `insurance` / `pension` |
| benefit_amount | NUMERIC(14,2) | NULL | | INR; NULL for non-monetary |
| benefit_frequency | VARCHAR(30) | NULL | | `one_time` / `monthly` / `quarterly` / `annual` |
| eligibility_summary | TEXT | NULL | | Human-readable |
| application_url | TEXT | NULL | | |
| documents_required | JSONB | NOT NULL DEFAULT `'[]'` | | `["aadhaar","income_certificate"]` |
| start_date | DATE | NULL | | |
| end_date | DATE | NULL | | Deadline |
| status | VARCHAR(20) | NOT NULL | `'active'` | `active` / `inactive` / `upcoming` |
| view_count | INTEGER | NOT NULL | `0` | Trending counter |
| application_count | INTEGER | NOT NULL | `0` | |
| is_active | BOOLEAN | NOT NULL | `true` | Soft delete |
| created_by | UUID | FK → users(id), NULL | | Admin who created |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| updated_at | TIMESTAMPTZ | NOT NULL | `now()` | |

### 3.3 `scheme_categories`

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| name | VARCHAR(150) | UNIQUE, NOT NULL | |
| slug | VARCHAR(150) | UNIQUE, NOT NULL | |
| description | TEXT | NULL | |
| icon | VARCHAR(100) | NULL | |
| parent_id | UUID | FK → scheme_categories(id), NULL | Sub-categories |
| sort_order | INTEGER | NOT NULL | `0` |
| is_active | BOOLEAN | NOT NULL | `true` |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.4 `scheme_eligibility_criteria`

Machine-readable rules consumed by the eligibility engine.

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| scheme_id | UUID | FK → schemes(id) ON DELETE CASCADE, NOT NULL | | |
| criterion_key | VARCHAR(100) | NOT NULL | | `annual_income_inr`, `age_years`, `caste_category`, `state`, `gender`, `land_holding_acres`, `occupation` |
| operator | `criterion_operator` | NOT NULL | | |
| criterion_value | JSONB | NOT NULL | | `{"max": 200000}` or `["SC","ST"]` |
| is_mandatory | BOOLEAN | NOT NULL | `true` | If false → soft/preference criterion |
| description | TEXT | NULL | | Explanation shown to user on failure |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

Constraint: `UNIQUE (scheme_id, criterion_key, operator)`.

### 3.5 `documents`

Master catalog of supported document types.

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| type | `document_type` | UNIQUE, NOT NULL | |
| name | VARCHAR(150) | NOT NULL | Display name |
| description | TEXT | NULL | |
| ocr_template | JSONB | NULL | Field map for Tesseract extraction |
| max_size_mb | INTEGER | NOT NULL | `10` |
| allowed_formats | JSONB | NOT NULL | `["image/png","image/jpeg","application/pdf"]` |
| is_active | BOOLEAN | NOT NULL | `true` |

### 3.6 `user_documents`

Instances uploaded by users.

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| user_id | UUID | FK → users(id) ON DELETE CASCADE, NOT NULL | | |
| document_id | UUID | FK → documents(id), NOT NULL | | |
| file_path | VARCHAR(500) | NOT NULL | | Object-storage key (S3/MinIO) |
| file_name | VARCHAR(255) | NOT NULL | | Original filename |
| file_size_bytes | BIGINT | NOT NULL | | |
| mime_type | VARCHAR(100) | NOT NULL | | |
| file_hash | VARCHAR(64) | NOT NULL | | SHA-256, dedup + integrity |
| status | `ocr_status` | NOT NULL | `'pending'` | |
| is_verified | BOOLEAN | NOT NULL | `false` | Officer-verified |
| verified_by | UUID | FK → users(id), NULL | | Officer user id |
| expires_at | DATE | NULL | | Document validity date |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| updated_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| deleted_at | TIMESTAMPTZ | NULL | | Soft delete |

### 3.7 `extracted_document_data`

OCR output (Tesseract / Whisper for audio). One row per extraction attempt; latest successful row per user_document is authoritative.

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| user_document_id | UUID | FK → user_documents(id) ON DELETE CASCADE, NOT NULL | | |
| user_id | UUID | FK → users(id) ON DELETE CASCADE, NOT NULL | | Denormalized for RLS |
| fields | JSONB | NOT NULL | | `{"name": "...", "aadhaar_last4": "1234", "dob": "1990-01-15"}` |
| raw_text | TEXT | NULL | | Full OCR text |
| confidence_score | NUMERIC(4,3) | NULL | | 0.000–1.000 |
| needs_review | BOOLEAN | NOT NULL | `false` | True when confidence < 0.85 |
| extraction_engine | VARCHAR(50) | NOT NULL | `'tesseract'` | `tesseract` / `whisper` / `gemini-vision` |
| extraction_meta | JSONB | NULL | | Timings, language detected, warnings |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

### 3.8 `chat_sessions`

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| user_id | UUID | FK → users(id) ON DELETE CASCADE, NOT NULL | |
| title | VARCHAR(300) | NOT NULL | `'New Conversation'` (auto-generated from first message) |
| language | VARCHAR(10) | NOT NULL | `'hi'` |
| channel | VARCHAR(20) | NOT NULL | `'web'` (`web` / `voice` / `whatsapp` / `mobile`) |
| agent_trace | JSONB | NULL | Multi-agent routing metadata |
| is_active | BOOLEAN | NOT NULL | `true` |
| last_message_at | TIMESTAMPTZ | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |
| updated_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.9 `chat_messages`

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| session_id | UUID | FK → chat_sessions(id) ON DELETE CASCADE, NOT NULL | | |
| role | `chat_role` | NOT NULL | | |
| content | TEXT | NOT NULL | | Assistant content in session language |
| content_translated | JSONB | NULL | | Optional translations |
| sources | JSONB | NULL | | RAG citations: `[{"scheme_id": "...", "chunk_id": "...", "score": 0.91}]` |
| tokens_in / tokens_out | INTEGER | NULL | | LLM usage accounting |
| latency_ms | INTEGER | NULL | | |
| feedback_id | UUID | FK → feedback(id), NULL | | Thumbs up/down |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

### 3.10 `eligibility_checks`

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| user_id | UUID | FK → users(id) ON DELETE CASCADE, NOT NULL | | |
| user_profile_snapshot | JSONB | NOT NULL | | Profile attributes used at evaluation time |
| input_source | VARCHAR(20) | NOT NULL | `'profile'` | `profile` / `manual` / `ocr` |
| schemes_evaluated | INTEGER | NOT NULL | `0` | |
| eligible_count | INTEGER | NOT NULL | `0` | |
| engine_version | VARCHAR(20) | NOT NULL | `'1.0'` | |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

### 3.11 `eligibility_results`

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| check_id | UUID | FK → eligibility_checks(id) ON DELETE CASCADE, NOT NULL | | |
| scheme_id | UUID | FK → schemes(id), NOT NULL | | |
| status | `eligibility_status` | NOT NULL | | |
| match_score | NUMERIC(5,2) | NOT NULL | | 0–100 |
| matched_criteria | JSONB | NOT NULL | `'[]'` | |
| missing_criteria | JSONB | NOT NULL | `'[]'` | Criterion descriptions + how to satisfy |
| explanation | TEXT | NULL | | LLM-generated, localized |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

Constraint: `UNIQUE (check_id, scheme_id)`.

### 3.12 `notifications`

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| user_id | UUID | FK → users(id) ON DELETE CASCADE, NOT NULL | |
| type | `notification_type` | NOT NULL | |
| channel | `notification_channel` | NOT NULL | `'in_app'` |
| title | VARCHAR(300) | NOT NULL | |
| body | TEXT | NOT NULL | |
| data | JSONB | NULL | Deep-link payload: `{"scheme_id": "..."}` |
| related_scheme_id | UUID | FK → schemes(id), NULL | |
| is_read | BOOLEAN | NOT NULL | `false` |
| read_at | TIMESTAMPTZ | NULL | |
| sent_at | TIMESTAMPTZ | NULL | Set by dispatcher |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.13 `feedback`

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| user_id | UUID | FK → users(id) ON DELETE SET NULL, NULL | Anonymous feedback allowed |
| type | `feedback_type` | NOT NULL | |
| rating | SMALLINT | CHECK (`rating BETWEEN 1 AND 5`) | |
| comment | TEXT | NULL | |
| scheme_id | UUID | FK → schemes(id), NULL | |
| message_id | UUID | NULL | Related chat message (no FK — avoids circular dep) |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.14 `analytics_events`

Append-only event stream (also mirrored to Redis stream for real-time dashboard).

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| user_id | UUID | FK → users(id) ON DELETE SET NULL, NULL | Anonymous events allowed |
| event_name | VARCHAR(100) | NOT NULL | e.g. `scheme_viewed`, `chat_started`, `eligibility_check`, `voice_query` |
| properties | JSONB | NOT NULL | `'{}'` |
| session_id | UUID | NULL | Web session, not chat session |
| device_type | VARCHAR(20) | NULL | `mobile` / `desktop` / `tablet` |
| app_version | VARCHAR(20) | NULL | |
| ip_hash | VARCHAR(64) | NULL | Hashed IP for privacy |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.15 `audit_logs`

Tamper-evident administrative audit trail (append-only; no UPDATE/DELETE grants in production).

| Column | Type | Constraints | Default |
|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` |
| actor_id | UUID | FK → users(id) ON DELETE SET NULL, NULL | NULL for system actions |
| actor_role | `user_role` | NULL | Snapshot |
| action | `audit_action` | NOT NULL | |
| entity_type | VARCHAR(100) | NOT NULL | e.g. `scheme`, `user`, `knowledge_document` |
| entity_id | UUID | NULL | |
| old_values | JSONB | NULL | |
| new_values | JSONB | NULL | |
| ip_address | INET | NULL | |
| user_agent | VARCHAR(500) | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` |

### 3.16 `knowledge_documents`

Source documents for the RAG pipeline (scheme guidelines, FAQs, circulars).

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| title | VARCHAR(400) | NOT NULL | | |
| source_url | TEXT | NULL | | |
| source_type | VARCHAR(30) | NOT NULL | `'government_portal'` | |
| scheme_id | UUID | FK → schemes(id), NULL | | |
| content_hash | VARCHAR(64) | NOT NULL | | Dedup on re-ingest |
| language | VARCHAR(10) | NOT NULL | `'en'` | Primary language |
| metadata | JSONB | NOT NULL | `'{}'` | |
| is_active | BOOLEAN | NOT NULL | `true` | Deactivated docs excluded from retrieval |
| ingested_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |
| updated_at | TIMESTAMPTZ | NOT NULL | `now()` | |

Constraint: `UNIQUE (content_hash, language)`.

### 3.17 `knowledge_chunks`

Chunked, embedded text. **pgvector table** — see [Section 6](#6-pgvector-schema).

| Column | Type | Constraints | Default | Notes |
|---|---|---|---|---|
| id | UUID | PK | `gen_random_uuid()` | |
| document_id | UUID | FK → knowledge_documents(id) ON DELETE CASCADE, NOT NULL | | |
| chunk_index | INTEGER | NOT NULL | | Ordering within document |
| chunk_text | TEXT | NOT NULL | | ~512 tokens |
| embedding | VECTOR(384) | NOT NULL | | HNSW-indexed |
| language | VARCHAR(10) | NOT NULL | | Chunk-level language (docs may be multilingual) |
| token_count | INTEGER | NOT NULL | | |
| metadata | JSONB | NOT NULL | `'{}'` | Heading, page, section |
| created_at | TIMESTAMPTZ | NOT NULL | `now()` | |

Constraint: `UNIQUE (document_id, chunk_index)`.

---

## 4. Relationships Summary

| Relationship | Cardinality | On delete |
|---|---|---|
| scheme_categories → schemes | 1:N | RESTRICT |
| schemes → scheme_eligibility_criteria | 1:N | CASCADE |
| users → user_documents | 1:N | CASCADE |
| documents → user_documents | 1:N | RESTRICT |
| user_documents → extracted_document_data | 1:N | CASCADE |
| users → chat_sessions → chat_messages | 1:N, 1:N | CASCADE, CASCADE |
| users → eligibility_checks → eligibility_results | 1:N, 1:N | CASCADE, CASCADE |
| schemes → eligibility_results | 1:N | RESTRICT |
| users → notifications | 1:N | CASCADE |
| users → feedback, analytics_events | 1:N | SET NULL |
| users → audit_logs | 1:N | SET NULL |
| knowledge_documents → knowledge_chunks | 1:N | CASCADE |
| feedback ↔ chat_messages | 1:1 (nullable FK on chat_messages) | SET NULL |

---

## 5. Indexes

Beyond primary keys and unique constraints:

| Table | Index | Purpose |
|---|---|---|
| users | `idx_users_role`, `idx_users_state_district`, `idx_users_created_at` | Admin lists, cohort analytics |
| schemes | `idx_schemes_category`, `idx_schemes_status`, `idx_schemes_department`, `idx_schemes_state_scope`, `idx_schemes_view_count DESC` | Filters + trending |
| schemes | `idx_schemes_name_trgm` (GIN, `pg_trgm`) | Fuzzy scheme search |
| scheme_eligibility_criteria | `idx_sec_scheme_id`, `idx_sec_criterion_key` | Eligibility engine bulk fetch |
| user_documents | `idx_ud_user_id`, `idx_ud_user_doc_status`, `idx_ud_file_hash` | History, OCR queue, dedup |
| extracted_document_data | `idx_edd_user_document_id`, GIN `idx_edd_fields` | JSONB lookups |
| chat_sessions | `idx_cs_user_id`, `idx_cs_last_message_at DESC` | History ordering |
| chat_messages | `idx_cm_session_created` `(session_id, created_at DESC)` | Message pagination |
| eligibility_results | `idx_er_check_id`, `idx_er_scheme_status` `(scheme_id, status)` | Officer dashboards |
| notifications | `idx_notif_user_read` `(user_id, is_read, created_at DESC)` | Unread badge query |
| feedback | `idx_fb_scheme_id`, `idx_fb_type_created` | Rating aggregates |
| analytics_events | `idx_ae_event_created` `(event_name, created_at DESC)`, GIN `idx_ae_properties` | Dashboard rollups |
| audit_logs | `idx_audit_actor_created`, `idx_audit_entity` `(entity_type, entity_id)` | Forensics |
| knowledge_documents | `idx_kd_scheme_id`, `idx_kd_is_active` | Retrieval pre-filter |
| knowledge_chunks | **HNSW** `idx_kc_embedding_hnsw` on `embedding vector_cosine_ops`, `idx_kc_document_id`, `idx_kc_language` | ANN similarity search |

---

## 6. pgVector Schema

The RAG pipeline stores one `vector(384)` embedding per knowledge chunk (multilingual MiniLM-class or Gemini embedding model, 384 dimensions, cosine similarity).

```sql
-- 1. Enable the extension (superuser / RDS privileged role required)
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Embedding column (already part of knowledge_chunks DDL, shown in isolation)
ALTER TABLE knowledge_chunks
    ADD COLUMN embedding vector(384) NOT NULL;

-- 3. HNSW approximate-nearest-neighbour index (cosine distance)
CREATE INDEX idx_kc_embedding_hnsw
    ON knowledge_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- 4. Tuning (session level, set by the application on connect)
ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';  -- optional
SET hnsw.ef_search = 80;   -- recall/latency trade-off (default 40)

-- 5. Example similarity query used by the RAG retriever
SELECT c.id, c.document_id, c.chunk_text,
       1 - (c.embedding <=> $1::vector) AS similarity
FROM knowledge_chunks c
JOIN knowledge_documents d ON d.id = c.document_id
WHERE d.is_active = true
  AND c.language = $2
ORDER BY c.embedding <=> $1::vector
LIMIT 8;
```

Notes:

- **HNSW over IVFFlat** is chosen because ingestion is incremental and HNSW does not require periodic retraining of centroids; it also gives better recall for `LIMIT 8` style retrieval.
- If switching to a 768- or 1536-dimension embedding model, the column type and index must be rebuilt (`ALTER TABLE ... ALTER COLUMN ... TYPE vector(768)` re-embeds nothing — dimensions must match the model, so a new column + backfill + swap is the safe path).
- SQLAlchemy integration uses `pgvector.sqlalchemy.Vector`:
  ```python
  from pgvector.sqlalchemy import Vector
  embedding = mapped_column(Vector(384), nullable=False)
  ```

---

## 7. Complete DDL Script

The following script is runnable top-to-bottom on a fresh PostgreSQL 16 database.

```sql
-- ============================================================
-- JanMitra AI — Full DDL Script
-- Target: PostgreSQL 16 + pgvector
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------- ENUMS ----------
CREATE TYPE user_role AS ENUM ('citizen', 'officer', 'admin', 'super_admin');
CREATE TYPE gender AS ENUM ('male', 'female', 'other', 'undisclosed');
CREATE TYPE document_type AS ENUM ('aadhaar', 'pan', 'income_certificate', 'caste_certificate',
                                   'domicile_certificate', 'ration_card', 'driving_license',
                                   'passport', 'voter_id', 'bank_passbook', 'other');
CREATE TYPE ocr_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'needs_review');
CREATE TYPE chat_role AS ENUM ('user', 'assistant', 'system', 'tool');
CREATE TYPE eligibility_status AS ENUM ('eligible', 'not_eligible', 'potentially_eligible', 'documents_required');
CREATE TYPE criterion_operator AS ENUM ('eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'in', 'not_in', 'between', 'contains');
CREATE TYPE notification_channel AS ENUM ('in_app', 'push', 'sms', 'email', 'whatsapp');
CREATE TYPE notification_type AS ENUM ('scheme_update', 'deadline_alert', 'application_status',
                                        'eligibility_match', 'system', 'announcement');
CREATE TYPE feedback_type AS ENUM ('chat_response', 'recommendation', 'ocr_result', 'eligibility_result', 'general');
CREATE TYPE audit_action AS ENUM ('create', 'read', 'update', 'delete', 'login', 'logout',
                                  'export', 'permission_change', 'ai_query');

-- ---------- USERS (single identity table incl. admins/officers via role enum) ----------
CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone               VARCHAR(15)  NOT NULL UNIQUE,
    email               VARCHAR(255) UNIQUE,
    password_hash       VARCHAR(255),
    full_name           VARCHAR(200) NOT NULL,
    role                user_role    NOT NULL DEFAULT 'citizen',
    date_of_birth       DATE,
    gender              gender,
    aadhaar_hash        VARCHAR(64)  UNIQUE,
    aadhaar_encrypted   BYTEA,
    state               VARCHAR(100),
    district            VARCHAR(100),
    annual_income_inr   NUMERIC(12,2),
    caste_category      VARCHAR(50),
    occupation          VARCHAR(150),
    preferred_language  VARCHAR(10)  NOT NULL DEFAULT 'hi',
    is_phone_verified   BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
    last_login_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- SCHEME CATEGORIES ----------
CREATE TABLE scheme_categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL UNIQUE,
    slug        VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,
    icon        VARCHAR(100),
    parent_id   UUID REFERENCES scheme_categories(id),
    sort_order  INTEGER      NOT NULL DEFAULT 0,
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- SCHEMES ----------
CREATE TABLE schemes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_code         VARCHAR(300) NOT NULL UNIQUE,
    name                VARCHAR(300) NOT NULL,
    name_local          JSONB        NOT NULL DEFAULT '{}'::jsonb,
    description         TEXT         NOT NULL,
    category_id         UUID         NOT NULL REFERENCES scheme_categories(id),
    department          VARCHAR(200) NOT NULL,
    state_scope         VARCHAR(100) NOT NULL DEFAULT 'central',
    benefit_type        VARCHAR(50)  NOT NULL,
    benefit_amount      NUMERIC(14,2),
    benefit_frequency   VARCHAR(30),
    eligibility_summary TEXT,
    application_url     TEXT,
    documents_required  JSONB        NOT NULL DEFAULT '[]'::jsonb,
    start_date          DATE,
    end_date            DATE,
    status              VARCHAR(20)  NOT NULL DEFAULT 'active',
    view_count          INTEGER      NOT NULL DEFAULT 0,
    application_count   INTEGER      NOT NULL DEFAULT 0,
    is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by          UUID REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- SCHEME ELIGIBILITY CRITERIA ----------
CREATE TABLE scheme_eligibility_criteria (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_id       UUID                NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
    criterion_key   VARCHAR(100)        NOT NULL,
    operator        criterion_operator  NOT NULL,
    criterion_value JSONB               NOT NULL,
    is_mandatory    BOOLEAN             NOT NULL DEFAULT TRUE,
    description     TEXT,
    created_at      TIMESTAMPTZ         NOT NULL DEFAULT now(),
    UNIQUE (scheme_id, criterion_key, operator)
);

-- ---------- DOCUMENTS (master catalog) ----------
CREATE TABLE documents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type            document_type NOT NULL UNIQUE,
    name            VARCHAR(150)  NOT NULL,
    description     TEXT,
    ocr_template    JSONB,
    max_size_mb     INTEGER       NOT NULL DEFAULT 10,
    allowed_formats JSONB         NOT NULL DEFAULT '["image/png","image/jpeg","application/pdf"]'::jsonb,
    is_active       BOOLEAN       NOT NULL DEFAULT TRUE
);

-- ---------- USER DOCUMENTS ----------
CREATE TABLE user_documents (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id   UUID         NOT NULL REFERENCES documents(id),
    file_path     VARCHAR(500) NOT NULL,
    file_name     VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT     NOT NULL,
    mime_type     VARCHAR(100) NOT NULL,
    file_hash     VARCHAR(64)  NOT NULL,
    status        ocr_status   NOT NULL DEFAULT 'pending',
    is_verified   BOOLEAN      NOT NULL DEFAULT FALSE,
    verified_by   UUID REFERENCES users(id),
    expires_at    DATE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    deleted_at    TIMESTAMPTZ
);

-- ---------- EXTRACTED DOCUMENT DATA ----------
CREATE TABLE extracted_document_data (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_document_id  UUID         NOT NULL REFERENCES user_documents(id) ON DELETE CASCADE,
    user_id           UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    fields            JSONB        NOT NULL,
    raw_text          TEXT,
    confidence_score  NUMERIC(4,3),
    needs_review      BOOLEAN      NOT NULL DEFAULT FALSE,
    extraction_engine VARCHAR(50)  NOT NULL DEFAULT 'tesseract',
    extraction_meta   JSONB,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- FEEDBACK (before chat_messages due to FK) ----------
CREATE TABLE feedback (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    type       feedback_type NOT NULL,
    rating     SMALLINT CHECK (rating BETWEEN 1 AND 5),
    comment    TEXT,
    scheme_id  UUID REFERENCES schemes(id),
    message_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- CHAT SESSIONS ----------
CREATE TABLE chat_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           VARCHAR(300) NOT NULL DEFAULT 'New Conversation',
    language        VARCHAR(10)  NOT NULL DEFAULT 'hi',
    channel         VARCHAR(20)  NOT NULL DEFAULT 'web',
    agent_trace     JSONB,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    last_message_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- CHAT MESSAGES ----------
CREATE TABLE chat_messages (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id        UUID       NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role              chat_role  NOT NULL,
    content           TEXT       NOT NULL,
    content_translated JSONB,
    sources           JSONB,
    tokens_in         INTEGER,
    tokens_out        INTEGER,
    latency_ms        INTEGER,
    feedback_id       UUID REFERENCES feedback(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- ELIGIBILITY CHECKS ----------
CREATE TABLE eligibility_checks (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_profile_snapshot JSONB      NOT NULL,
    input_source         VARCHAR(20) NOT NULL DEFAULT 'profile',
    schemes_evaluated    INTEGER     NOT NULL DEFAULT 0,
    eligible_count       INTEGER     NOT NULL DEFAULT 0,
    engine_version       VARCHAR(20) NOT NULL DEFAULT '1.0',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- ELIGIBILITY RESULTS ----------
CREATE TABLE eligibility_results (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    check_id          UUID                 NOT NULL REFERENCES eligibility_checks(id) ON DELETE CASCADE,
    scheme_id         UUID                 NOT NULL REFERENCES schemes(id),
    status            eligibility_status   NOT NULL,
    match_score       NUMERIC(5,2)         NOT NULL,
    matched_criteria  JSONB                NOT NULL DEFAULT '[]'::jsonb,
    missing_criteria  JSONB                NOT NULL DEFAULT '[]'::jsonb,
    explanation       TEXT,
    created_at        TIMESTAMPTZ          NOT NULL DEFAULT now(),
    UNIQUE (check_id, scheme_id)
);

-- ---------- NOTIFICATIONS ----------
CREATE TABLE notifications (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID                NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type              notification_type   NOT NULL,
    channel           notification_channel NOT NULL DEFAULT 'in_app',
    title             VARCHAR(300)        NOT NULL,
    body              TEXT                NOT NULL,
    data              JSONB,
    related_scheme_id UUID REFERENCES schemes(id),
    is_read           BOOLEAN             NOT NULL DEFAULT FALSE,
    read_at           TIMESTAMPTZ,
    sent_at           TIMESTAMPTZ,
    created_at        TIMESTAMPTZ         NOT NULL DEFAULT now()
);

-- ---------- ANALYTICS EVENTS ----------
CREATE TABLE analytics_events (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    event_name  VARCHAR(100) NOT NULL,
    properties  JSONB        NOT NULL DEFAULT '{}'::jsonb,
    session_id  UUID,
    device_type VARCHAR(20),
    app_version VARCHAR(20),
    ip_hash     VARCHAR(64),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- AUDIT LOGS ----------
CREATE TABLE audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role  user_role,
    action      audit_action NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id   UUID,
    old_values  JSONB,
    new_values  JSONB,
    ip_address  INET,
    user_agent  VARCHAR(500),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- KNOWLEDGE DOCUMENTS ----------
CREATE TABLE knowledge_documents (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title        VARCHAR(400) NOT NULL,
    source_url   TEXT,
    source_type  VARCHAR(30)  NOT NULL DEFAULT 'government_portal',
    scheme_id    UUID REFERENCES schemes(id),
    content_hash VARCHAR(64)  NOT NULL,
    language     VARCHAR(10)  NOT NULL DEFAULT 'en',
    metadata     JSONB        NOT NULL DEFAULT '{}'::jsonb,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    ingested_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (content_hash, language)
);

-- ---------- KNOWLEDGE CHUNKS (pgvector) ----------
CREATE TABLE knowledge_chunks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID        NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER     NOT NULL,
    chunk_text  TEXT        NOT NULL,
    embedding   vector(384) NOT NULL,
    language    VARCHAR(10) NOT NULL,
    token_count INTEGER     NOT NULL,
    metadata    JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, chunk_index)
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_users_role              ON users (role);
CREATE INDEX idx_users_state_district    ON users (state, district);
CREATE INDEX idx_users_created_at        ON users (created_at);

CREATE INDEX idx_schemes_category        ON schemes (category_id);
CREATE INDEX idx_schemes_status          ON schemes (status);
CREATE INDEX idx_schemes_department      ON schemes (department);
CREATE INDEX idx_schemes_state_scope     ON schemes (state_scope);
CREATE INDEX idx_schemes_view_count      ON schemes (view_count DESC);
CREATE INDEX idx_schemes_name_trgm       ON schemes USING gin (name gin_trgm_ops);

CREATE INDEX idx_sec_scheme_id           ON scheme_eligibility_criteria (scheme_id);
CREATE INDEX idx_sec_criterion_key       ON scheme_eligibility_criteria (criterion_key);

CREATE INDEX idx_ud_user_id              ON user_documents (user_id);
CREATE INDEX idx_ud_user_doc_status      ON user_documents (user_id, status);
CREATE INDEX idx_ud_file_hash            ON user_documents (file_hash);

CREATE INDEX idx_edd_user_document_id    ON extracted_document_data (user_document_id);
CREATE INDEX idx_edd_fields              ON extracted_document_data USING gin (fields);

CREATE INDEX idx_cs_user_id              ON chat_sessions (user_id);
CREATE INDEX idx_cs_last_message_at      ON chat_sessions (last_message_at DESC);

CREATE INDEX idx_cm_session_created      ON chat_messages (session_id, created_at DESC);

CREATE INDEX idx_er_check_id             ON eligibility_results (check_id);
CREATE INDEX idx_er_scheme_status        ON eligibility_results (scheme_id, status);

CREATE INDEX idx_notif_user_read         ON notifications (user_id, is_read, created_at DESC);

CREATE INDEX idx_fb_scheme_id            ON feedback (scheme_id);
CREATE INDEX idx_fb_type_created         ON feedback (type, created_at DESC);

CREATE INDEX idx_ae_event_created        ON analytics_events (event_name, created_at DESC);
CREATE INDEX idx_ae_properties           ON analytics_events USING gin (properties);

CREATE INDEX idx_audit_actor_created     ON audit_logs (actor_id, created_at DESC);
CREATE INDEX idx_audit_entity            ON audit_logs (entity_type, entity_id);

CREATE INDEX idx_kd_scheme_id            ON knowledge_documents (scheme_id);
CREATE INDEX idx_kd_is_active            ON knowledge_documents (is_active);

CREATE INDEX idx_kc_document_id          ON knowledge_chunks (document_id);
CREATE INDEX idx_kc_language             ON knowledge_chunks (language);

-- HNSW vector index (cosine distance)
CREATE INDEX idx_kc_embedding_hnsw
    ON knowledge_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- ---------- updated_at TRIGGER ----------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at    BEFORE UPDATE ON users              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_schemes_updated_at  BEFORE UPDATE ON schemes            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_ud_updated_at       BEFORE UPDATE ON user_documents     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_cs_updated_at       BEFORE UPDATE ON chat_sessions     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_kd_updated_at       BEFORE UPDATE ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
```

---

## 8. Alembic Migrations

The SQL above is the canonical schema reference, but **all schema changes in JanMitra AI are managed through Alembic** — never applied manually to shared environments.

### Setup

```bash
alembic init migrations          # once, at backend/ root
alembic revision --autogenerate -m "create_core_tables"
alembic upgrade head
```

`alembic.ini` / `env.py` notes:

- Use the async engine: `from alembic.ext.asyncio import AsyncEngine`.
- Import all SQLAlchemy models in `env.py` so autogenerate detects them.
- For pgvector, register the importable composite:

```python
# migrations/env.py
from pgvector.sqlalchemy import Vector
import sqlalchemy as sa

# teach Alembic how to render the vector type
sa.Vector = Vector  # then in migration files use:
# sa.Column('embedding', Vector(384), nullable=False)
```

And in generated migrations, raw DDL for anything Alembic cannot autogenerate:

```python
def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.create_index(
        'idx_kc_embedding_hnsw', 'knowledge_chunks',
        sa.text('embedding vector_cosine_ops'),
        postgresql_using='hnsw',
        postgresql_with={'m': 16, 'ef_construction': 64},
    )
```

### Workflow rules

1. One logical change per revision; message format: `NNN_short_description` (e.g., `005_add_feedback_table`).
2. Never edit a revision after it has been applied to a shared environment — always add a new revision.
3. Revisions must be downgrade-safe where feasible (`op.drop_table`, `op.drop_index`, etc.).
4. CI runs `alembic upgrade head` against a disposable Postgres+pgvector container (service image `pgvector/pgvector:pg16`) before tests.
5. Data migrations (backfills, e.g., embedding existing chunks) go in separate revisions from DDL changes, batched to avoid long locks.
