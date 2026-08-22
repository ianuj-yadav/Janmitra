# JanMitra AI — Administrator / Officer Manual

**Document ID:** JM-AM-13 | **Version:** 1.0 | **Last Updated:** 2026-08-21

Operating guide for department officers, scheme administrators, and system admins of the JanMitra AI officer console.

---

## Table of Contents

1. [Login & Roles](#1-login--roles)
2. [Dashboard Overview](#2-dashboard-overview)
3. [Scheme Management](#3-scheme-management)
4. [User Management](#4-user-management)
5. [Analytics](#5-analytics)
6. [Reports](#6-reports)
7. [Knowledge Base Management](#7-knowledge-base-management)
8. [Audit Logs](#8-audit-logs)

---

## 1. Login & Roles

### 1.1 Signing in

1. Open `https://janmitra.gov.in/officer`.
2. Enter your official **email/employee ID** and password.
3. Complete **2-factor authentication** (OTP to registered mobile / TOTP app).
4. First login: you must change the temporary password and register a phone for OTP.

> Accounts lock for 30 minutes after 5 failed attempts. Contact the system admin to unlock.

### 1.2 Roles & Permissions

| Role | Who | Can do |
|---|---|---|
| **Scheme Officer** | Department scheme managers | View dashboards & analytics; manage assigned schemes; upload knowledge documents; respond to escalations |
| **Analyst** | District/state monitoring cells | View dashboards, analytics, generate & export reports (read-only) |
| **User Admin** | State IT nodal officers | User management: create officer accounts, assign roles, deactivate |
| **System Admin** | Platform team (MeitY/NIK-team) | Everything: system config, model settings, audit logs, knowledge base approvals |
| **Auditor** | Compliance/audit departments | Read-only access to audit logs and reports |

Actions you cannot perform are hidden — if you need access, request it from a User Admin.

---

## 2. Dashboard Overview

After login you land on the **dashboard**. Use the **State / District / Date-range** selectors at the top — every widget respects them.

### Key metrics explained

| Metric | Definition | Why it matters |
|---|---|---|
| **Active citizens** | Unique logins in the period | Adoption trend |
| **Chat sessions / queries** | Number of AI conversations & questions | Demand volume |
| **Eligibility checks run** | Completed eligibility assessments | Core-service usage |
| **Schemes matched** | Total eligible/maybe results served | Demand per scheme |
| **Avg. AI confidence** | Mean model confidence score across answers (0–1) | Quality of AI output |
| **Escalation rate** | % queries routed to human officers | Load on staff; AI gaps |
| **Avg. response time (p50/p95)** | Chat answer latency | User experience; p95 spikes indicate retrieval issues |
| **Documents processed** | Uploads with OCR completed | Document service usage |
| **Document issue rate** | % uploads flagged low-quality/missing fields | Common citizen document problems |
| **Fallback / "no info" rate** | % answers where AI had no verified information | Knowledge-base coverage gaps |

Colour conventions: green = within target, amber = watch, red = action needed.

---

## 3. Scheme Management

Path: **Schemes** in the left sidebar.

### 3.1 Add a scheme

1. **Schemes → + Add Scheme.**
2. Fill the scheme record:
   - Name (English + Hindi minimum; other languages optional — AI translates until official translation is entered)
   - Department, state/central, category, benefit type
   - Benefit details (amount, frequency, form — DBT/subsidy/service)
   - **Eligibility criteria** (structured — see 3.3)
   - Documents required (select from the standard list; add custom)
   - Application mode (online portal URL / offline office), fees, deadlines
   - Official references (ministry notification number, links)
3. Set **status**: Draft → Review → **Published**. Drafts are invisible to citizens.
4. Save. Published schemes appear in citizen search and eligibility matching immediately.

### 3.2 Edit / disable a scheme

- **Edit:** open the scheme → **Edit** → change fields → **Save**. A new **version** is created automatically (history preserved; RAG chunks of the old version are deactivated, not deleted).
- **Disable:** **Actions → Disable**. Choose a reason (closed, superseded, annual pause). Disabled schemes stop appearing in search/eligibility but historical records remain. Re-enable any time.
- **Supersede:** link a closing scheme to its replacement so citizens get redirected ("This scheme is now X").

> **Important:** always update criteria and documents **before** the effective date, and publish a knowledge document for the change (§7) — otherwise the AI will answer from outdated rules.

### 3.3 Eligibility criteria editor

Criteria are entered as **structured rules**, not free text — this drives deterministic eligibility checks:

| Field | Example |
|---|---|
| Age range | 18–60 |
| Gender | Any / Male / Female / Transgender |
| Category | SC / ST / OBC / General / Any |
| Income ceiling | ≤ ₹ 3,00,000 / year (family) |
| Occupation | Farmer / Student / ... |
| State / district scope | All India / selected states / selected districts |
| Education, disability, special status (BPL, pregnant/lactating etc.) | as applicable |

Each rule gets a human-readable **reason template** ("Land-holding farmer family; age 18+") which the AI shows to citizens. Complex/negotiated rules can be marked **"Manual review"** — such schemes return **Maybe** to citizens with instructions.

---

## 4. User Management

Path: **Users** (User Admin / System Admin only). Applies to officer accounts; citizen accounts are self-registered and managed under **Citizens → view**.

- **View & search:** filter by role, department, district, status (active/locked/disabled). Search by name, email, or employee ID.
- **Create officer:** **+ Add User** → details, role, department/district scope → user receives a setup email with a temporary password.
- **Change role / scope:** open user → **Edit**.
- **Reset password / unlock:** **Actions → Reset password / Unlock** (user gets a reset link; for compliance, resets are logged).
- **Deactivate:** **Actions → Deactivate** with reason. Deactivated users cannot log in; their historical actions remain in audit logs. Reactivate if needed.
- **Bulk actions:** CSV import of officer accounts; bulk deactivate.

> Least-privilege rule: grant the narrowest role that fits the duty. All user-management actions are audit-logged.

---

## 5. Analytics

Path: **Analytics**. All charts respect the state/district/date filters.

### 5.1 What each view shows and how to read it

| View | Contents | How to interpret |
|---|---|---|
| **Most-searched schemes** | Ranking of schemes by citizen queries & search hits | Top rank = information demand. Pair with escalation/fallback rates: a top scheme with high "no info" rate = publish more knowledge docs (§7) |
| **Citizen issues / intents** | Breakdown of query intents: eligibility, payment not received, document help, application help, grievance | Spikes in "payment not received" indicate DBT delays worth flagging to the department |
| **District heat-map** | Usage, eligibility checks, escalations by district | Low-usage districts with high population = outreach/CSC awareness opportunity |
| **Response times** | p50/p95 AI answer latency over time | p95 consistently > 4 s: check model quota and index size; contact platform team |
| **AI confidence distribution** | Histogram of answer confidence; % answers < 0.6 confidence | A fat low-confidence tail means retrieval gaps or ambiguous content — review flagged chats |
| **Chat analytics** | Sessions, avg turns, 👍/👎 rate, top unanswered questions, language mix | Downvote clusters by topic = content or prompt issues. Top unanswered questions are your backlog for new knowledge docs |
| **Eligibility funnel** | Checks started → completed → schemes matched → applications generated | Drop-off between started/completed (long question flow) or matched/applied (difficult application) shows friction points |
| **Document analytics** | Uploads by type, OCR issue rate, most-missing documents | High missing-rate for a document (e.g., income certificate) suggests simplification or accepted-alternatives review |

### 5.2 Typical actions from analytics

- High searches + low knowledge coverage → upload scheme documents (§7).
- High escalations from one scheme → review its criteria clarity; annotate the scheme with clarifications.
- One district lagging → coordinate with district CSC coordinators.
- Low thumbs-up on a language → have translations reviewed by a language officer.

---

## 6. Reports

Path: **Reports**.

### 6.1 Generating a report

1. **Reports → + New Report** (or open a saved template).
2. Choose **type**:
   - *Usage & Adoption* — citizens, sessions, districts
   - *Scheme Demand* — searches, eligibility matches per scheme
   - *Grievance / Escalation Summary* — volumes, categories, resolution times
   - *AI Quality* — confidence, fallback rate, feedback
   - *Document Processing* — volumes, issue rates
3. Set scope: date range, state, district(s), scheme(s).
4. Click **Generate** → preview on screen.
5. **Export** as PDF (for review meetings), Excel/CSV (for further analysis), or **Schedule** (daily/weekly/monthly, emailed to selected recipients).

### 6.2 Notes

- Scheduled reports are visible under **Scheduled**; pause/edit/delete anytime.
- All generated and exported reports are recorded in the audit log (what, when, by whom, scope).
- Analysts can generate/export; modifying templates requires Scheme Officer or above.

---

## 7. Knowledge Base Management

Path: **Knowledge Base**. This is what the AI answers from (RAG) — the most important content workflow for answer quality.

### 7.1 Uploading knowledge documents

1. **Knowledge Base → + Upload Document.**
2. Attach the file (PDF preferred; also DOCX, HTML, scanned images) — e.g., scheme guidelines, FAQs, citizen charters, ministry circulars, state notifications.
3. Fill metadata: **linked scheme(s)**, department, **effective date**, language(s), document type (guideline / FAQ / circular / notification).
4. **Submit for processing.** The pipeline runs: OCR → structure extraction → chunking → embedding → indexing. Status moves through:
   - ⏳ Processing (typically minutes; large scanned PDFs longer)
   - 🔍 Ready for **Review** — a sample of extracted chunks is shown; verify text was read correctly (especially tables and Hindi scans)
   - ✅ **Published/Indexed** — now used by the AI
   - ❌ Failed — usually unreadable scans; re-upload a better copy or use the higher-accuracy OCR option
5. Approval: System Admin (or delegated Content Approver) publishes. Nothing enters the citizen-facing index without review.

### 7.2 Managing versions & freshness

- Uploading a revised circular for the same scheme creates **version N+1** and automatically deactivates version N's chunks — the AI stops citing the old version.
- Set **valid-until** dates where applicable; expired documents stop being retrieved.
- The dashboard's **"no info" rate** and **top unanswered questions** (§5) are your backlog: each recurring unanswered question is usually one missing document.
- Never upload: drafts, newspaper articles, unofficial summaries, or documents containing personal data. Official sources only.

### 7.3 Health checks

- **Coverage report** per scheme: # chunks, last-updated, languages available.
- **Retrieval test:** run sample questions against a draft document before publishing to confirm it retrieves.

---

## 8. Audit Logs

Path: **Audit Logs** (System Admin, Auditor).

### What is logged

Every significant action, with **who, what, when, from where (IP), and result**:

- Logins (success/failure), password resets, lockouts
- Scheme create/edit/disable/publish
- Eligibility criteria changes (old value → new value)
- Knowledge document upload/approve/version-supersede
- User management actions (role changes, deactivations)
- Report generation & export (incl. data scope exported)
- Citizen data accessed by officers (profile/document views)

### Using audit logs

1. **Audit Logs** → filter by user, action type, object (scheme/document/user), date range.
2. Click any entry for full detail, including before/after values for edits.
3. **Export** filtered results as CSV for compliance review.
4. Logs are **append-only and retained per department retention policy** (minimum 3 years recommended); no one, including System Admins, can edit or delete entries.

### Review cadence (recommended)

- **Weekly:** failed login clusters, exports of citizen data.
- **Monthly:** eligibility-criteria and scheme-status changes vs. official notifications.
- **On incident:** reconstruct via user/IP/time filters.

---

## Quick Reference — Common Tasks

| Task | Path |
|---|---|
| Check today's usage | Dashboard |
| Publish a new scheme | Schemes → + Add Scheme → Publish |
| Update scheme criteria | Schemes → open → Edit → criteria |
| Upload scheme guidelines for AI | Knowledge Base → + Upload Document |
| Find why AI gave no answer | Analytics → Chat analytics → Top unanswered questions |
| Add a district officer | Users → + Add User → role: Scheme Officer / Analyst |
| Deactivate a leaver | Users → open → Actions → Deactivate |
| Monthly state report | Reports → template "Usage & Adoption" → Schedule monthly |
| Check who changed a rule | Audit Logs → action: scheme.update |
