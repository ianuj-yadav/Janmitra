"""Tests for the backend upgrades: SSE chat streaming and the form assistant.

Run from the repo root:
    PYTHONPATH=ai-engine python -m pytest backend/tests/ -q
"""

from __future__ import annotations

import json
import os

from app.services import ai_provider  # noqa: F401 - reflects backend's AI wiring

STREAM_QUESTION = f"Tell me about the PM Kisan Samman Nidhi scheme ({os.urandom(3).hex()})"


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    """Parse ``event:``/``data:`` frames into (event_name, payload) pairs."""
    events: list[tuple[str, dict]] = []
    for block in raw.strip().split("\n\n"):
        name, data = None, None
        for line in block.splitlines():
            if line.startswith("event: "):
                name = line[len("event: "):]
            elif line.startswith("data: "):
                data = json.loads(line[len("data: "):])
        if name is not None:
            events.append((name, data))
    return events


# ------------------------------------------------------------------ streaming


def test_stream_events_order_and_reassembly(client, auth_headers):
    """meta -> delta... -> sources -> done, with the same answer as /ai/chat."""
    # fresh non-stream session: the reference answer for the same question
    reference = client.post(
        "/api/v1/ai/chat",
        headers=auth_headers,
        json={"message": STREAM_QUESTION, "language": "en"},
    )
    if not ai_provider.AI_AVAILABLE:
        assert reference.status_code == 503
        assert reference.json()["error"]["code"] == "AI_UNAVAILABLE"
        return
    assert reference.status_code == 200, reference.text
    expected_answer = reference.json()["answer"]
    assert expected_answer.strip()

    with client.stream(
        "POST",
        "/api/v1/ai/chat/stream",
        headers=auth_headers,
        json={"message": STREAM_QUESTION, "language": "en"},
    ) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        raw = response.read()

    events = _parse_sse(raw.decode("utf-8"))
    names = [name for name, _ in events]
    assert names[0] == "meta"
    assert names[-2] == "sources"
    assert names[-1] == "done"
    assert names.count("delta") > 1  # the answer arrives in many small chunks

    meta = events[0][1]
    assert meta["session_id"]
    assert meta["intent"] in {"eligibility", "scheme_info", "document_help", "greeting", "general"}
    assert meta["cached"] in (True, False)  # second identical question may hit the cache
    assert events[-1][1] == {"session_id": meta["session_id"]}

    sources_event = events[-2][1]
    assert isinstance(sources_event["sources"], list)
    assert 0.0 <= sources_event["confidence"] <= 1.0
    if meta["intent"] == "eligibility":
        assert sources_event["sources"] == []

    deltas = [payload["text"] for name, payload in events if name == "delta"]
    assert all(1 <= len(text.split()) <= 3 for text in deltas)
    assert " ".join(deltas) == expected_answer  # reassembled stream == /ai/chat answer

    # side effects: the streamed exchange was persisted like a normal chat
    messages = client.get(
        f"/api/v1/ai/chat/sessions/{meta['session_id']}/messages", headers=auth_headers
    )
    assert messages.status_code == 200
    assert [m["role"] for m in messages.json()["items"]] == ["user", "assistant"]
    assert messages.json()["items"][1]["content"] == expected_answer


def test_stream_works_without_auth(client):
    """Anonymous streaming is attributed to the guest account."""
    if not ai_provider.AI_AVAILABLE:
        return
    with client.stream(
        "POST",
        "/api/v1/ai/chat/stream",
        json={"message": "What is Ayushman Bharat?", "language": "en"},
    ) as response:
        assert response.status_code == 200
        raw = response.read()
    events = _parse_sse(raw.decode("utf-8"))
    assert [name for name, _ in events][0] == "meta"
    assert any(name == "delta" for name, _ in events)


# --------------------------------------------------------------------- forms


def _pm_kisan_answers() -> dict:
    return {
        "full_name": "Ramesh Yadav",
        "age": 41,
        "gender": "Male",
        "address": "Village Saidpur, Post Manjhanpur",
        "state": "Uttar Pradesh",
        "district": "Kaushambi",
        "annual_income": 72000,
        "phone": "9812345678",
        "occupation": "Farmer",
        "bank_account": "109876543210",
        "ifsc": "SBIN0000123",
        "land_details": "Khasra 78/2, village Saidpur, 2.0 acres",
        "consent": True,
    }


def test_forms_start_answers_submit_flow(client):
    if not ai_provider.AI_AVAILABLE:
        return

    start = client.post("/api/v1/ai/forms/pm-kisan/start")
    assert start.status_code == 201, start.text
    body = start.json()
    assert body["scheme_id"] == "pm-kisan"
    assert "Kisan" in body["scheme_name"]
    assert body["answered"] == {}
    ids = [q["id"] for q in body["questions"]]
    assert ids[:8] == ["full_name", "age", "gender", "address", "state", "district", "annual_income", "phone"]
    assert {"occupation", "bank_account", "ifsc", "land_details", "consent"} <= set(ids)  # pm-kisan specifics
    form_id = body["form_id"]

    # partial answers -> incomplete with the missing required ids reported
    partial = client.post(
        f"/api/v1/ai/forms/{form_id}/answers", json={"answers": {"full_name": "Ramesh Yadav"}}
    )
    assert partial.status_code == 200, partial.text
    partial_body = partial.json()
    assert partial_body["answered"]["full_name"] == "Ramesh Yadav"
    assert "age" in partial_body["missing"]
    assert partial_body["complete"] is False

    # submitting an incomplete form is rejected
    rejected = client.post(f"/api/v1/ai/forms/{form_id}/submit")
    assert rejected.status_code == 422

    # full answers -> complete; answers merge with the earlier partial save
    complete = client.post(
        f"/api/v1/ai/forms/{form_id}/answers", json={"answers": _pm_kisan_answers()}
    )
    assert complete.status_code == 200, complete.text
    assert complete.json()["complete"] is True
    assert complete.json()["missing"] == []

    submitted = client.post(f"/api/v1/ai/forms/{form_id}/submit")
    assert submitted.status_code == 200, submitted.text
    submission = submitted.json()
    application = submission["application"]
    letter = application["generated_text"]
    assert "Ramesh Yadav" in letter
    assert "Subject: Application for PM Kisan Samman Nidhi" in letter
    assert "Kaushambi" in letter and "9812345678" in letter
    assert application["applicant"]["full_name"] == "Ramesh Yadav"
    assert submission["checklist"] == ["Aadhaar Card", "Bank Passbook", "Land Record"]
    assert application["submitted_at"]

    # a submitted form cannot be submitted twice
    again = client.post(f"/api/v1/ai/forms/{form_id}/submit")
    assert again.status_code == 409

    state = client.get(f"/api/v1/ai/forms/{form_id}")
    assert state.status_code == 200
    assert state.json()["status"] == "submitted"


def test_forms_owner_only_when_user_linked(client, auth_headers):
    if not ai_provider.AI_AVAILABLE:
        return
    start = client.post("/api/v1/ai/forms/pm-kisan/start", headers=auth_headers)
    assert start.status_code == 201
    form_id = start.json()["form_id"]

    mine = client.get(f"/api/v1/ai/forms/{form_id}", headers=auth_headers)
    assert mine.status_code == 200  # owner can read it

    anonymous = client.get(f"/api/v1/ai/forms/{form_id}")
    assert anonymous.status_code == 403  # linked to a user -> not publicly readable

    missing = client.get("/api/v1/ai/forms/does-not-exist")
    assert missing.status_code == 404
