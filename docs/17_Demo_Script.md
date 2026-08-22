# JanMitra AI — 5-Minute Hackathon Demo Script

> Run-of-show for the live demo. Rehearse at least 3 times; total runtime 5:00 with 30s buffer handled by the judge Q&A slot. Keep the backup video cued at all times.

---

## Timeline at a Glance

| Time | Segment | Screen |
|---|---|---|
| 0:00–0:20 | Hook + landing | Landing page |
| 0:20–0:50 | Register & language select | Register / onboarding |
| 0:50–1:40 | Hindi chat query ("PMAY explain in Hindi") | AI Chat |
| 1:40–2:40 | Eligibility check — farmer from UP | Eligibility Engine |
| 2:40–3:30 | Upload Aadhaar → OCR results | Document Analyzer |
| 3:30–4:10 | Voice assistant (speak a query) | Voice mode |
| 4:10–4:50 | Officer analytics dashboard | Admin dashboard |
| 4:50–5:00 | Close + call to action | Landing page |

---

## Detailed Script

### 0:00–0:20 — Hook & Landing

**On screen:** Landing page (localhost:3000 or the deployed Vercel URL), already loaded in a clean browser profile, 100% zoom.

**Narration:**
> "Meet Suresh, a farmer from Uttar Pradesh. India has over 1,500 government schemes, but Suresh can name maybe two. JanMitra AI is his AI companion for all of them — accessible, intelligent, and inclusive."

**Actions:**
- Point to tagline and module cards (do not click anything yet).

### 0:20–0:50 — Register & Language Select

**On screen:** Register page.

**Narration:**
> "Onboarding takes 20 seconds. Suresh registers with his phone number and — critically — picks his language. We support ten Indic languages, voice-first from day one."

**Actions:**
- Click **Register** → fill demo user (pre-typed in autofill or paste from notes) → select **हिन्दी** as language → submit.
- Land on the Hindi dashboard.

### 0:50–1:40 — Hindi Chat Query

**On screen:** AI Chat assistant.

**Narration:**
> "Now the core: a RAG chat assistant grounded in official scheme documents. Let's ask it in Hindi."

**Actions:**
- Type (or paste): **"पीएम आवास योजना क्या है? मुझे सरल भाषा में समझाइए।"**
- Send. While it streams, point out the **citations/sources** chip under the answer.

**Narration:**
> "Notice two things: the answer is in Hindi, and every claim is cited to the official PMAY document — no hallucination. That's retrieval-augmented generation over a vector database of government PDFs."

### 1:40–2:40 — Eligibility Check (Farmer Example)

**On screen:** Smart Eligibility Engine.

**Narration:**
> "Now the killer feature. Suresh asks: which schemes can *I* apply for?"

**Actions:**
- Go to **Eligibility** → enter profile: Farmer, Uttar Pradesh, age 42, landholding 1.5 acres, income band, category.
- Click **Check Eligibility** → results appear as cards: **PM-Kisan (eligible)**, **PMAY-G (eligible)**, **Ayushman Bharat (eligible)**, **Mudra Loan (conditional)**.

**Narration:**
> "The eligibility engine matches his profile against scheme rule sets and ranks personalized recommendations — PM-Kisan, PMAY, Ayushman Bharat, and a Mudra loan option. Each card shows why he qualifies and what to do next."

### 2:40–3:30 — Upload Aadhaar → OCR

**On screen:** Document Analyzer.

**Narration:**
> "Applying needs documents. Suresh has a photo of his Aadhaar on his phone."

**Actions:**
- Upload `datasets/samples/aadhaar-sample.png` (a **dummy/sample** card, never real PII).
- Show progress: processing → extracted fields panel (name, masked Aadhaar number, DOB, address).

**Narration:**
> "OCR extracts the fields automatically — Tesseract and Google Vision under the hood. These fields now pre-fill every application form, so Suresh never types his details twice."

### 3:30–4:10 — Voice Assistant

**On screen:** Voice mode (mic button).

**Narration:**
> "Suresh's mother can't read. JanMitra is voice-first."

**Actions:**
- Click mic → **speak clearly**: "किसान के लिए कौन सी योजना है?" → Whisper transcribes (point at the transcript) → answer appears in Hindi → **play TTS audio**.

**Narration:**
> "Whisper transcribes the Hindi speech, the same RAG pipeline answers, and she hears it spoken back. No reading, no typing."

*(If the room is noisy or mic fails: click a pre-loaded "sample voice query" button instead — see backup plan.)*

### 4:10–4:50 — Officer Analytics Dashboard

**On screen:** Log out → log in as the **officer/admin demo account** (credentials pre-filled).

**Narration:**
> "Finally, the government side — because JanMitra is two-sided DPI."

**Actions:**
- Show KPI tiles (queries, eligibility checks, applications), the **scheme funnel** chart, and the **district heatmap**. Hover one district.

**Narration:**
> "An officer sees the funnel from discovery to application, and exactly which districts are dropping off — turning exclusion into a visible, fixable data problem."

### 4:50–5:00 — Close

**On screen:** Return to landing page.

**Narration:**
> "One companion: discovers schemes, explains them in your language, reads your documents, and shows governments where they're failing citizens. That's JanMitra AI. Dhanyavaad!"

---

## Backup Plan (if live demo fails)

1. **Pre-recorded video (primary fallback):** a 4:30 screen+audio recording of this exact script, cued at 0:00 on the presenter laptop and a USB stick + local file (not YouTube). If anything breaks mid-demo, say: "Let me show you the recorded run while we fix this," and switch within 10 seconds.
2. **Offline mode:** frontend + backend running locally via `docker compose up`, Gemini API replaced by cached-response mode (`AI_MODE=mock`), so no internet dependency for the chat demo.
3. **Static screenshots:** the four screenshots in `docs/assets/` keyed to the four demo segments, presentable in 60s if all compute fails.
4. **Voice fallback:** pre-transcribed "sample voice query" button that replays a stored Whisper transcript + TTS answer.
5. **OCR fallback:** screenshot of the already-extracted fields panel.

**Rule:** never debug on stage for more than 15 seconds. Switch to fallback immediately.

---

## Setup Checklist (T-minus)

**Night before:**
- [ ] Deploy fresh to Vercel (frontend) + Render (backend); verify all endpoints
- [ ] Re-seed demo database: 1 citizen account, 1 officer account, scheme rules, chat history
- [ ] Record and verify the backup video (watch it end-to-end)
- [ ] Charge laptop, phone hotspot, and spare battery

**1 hour before:**
- [ ] Run the full script once on the actual demo machine + actual Wi-Fi
- [ ] Verify: Gemini API quota, Google Vision quota, Whisper model loaded, TTS audio plays
- [ ] Browser: clean profile, zoom 100–125%, bookmarks bar hidden, autofill loaded
- [ ] Dummy Aadhaar sample accessible from desktop; no real PII anywhere
- [ ] Tabs pre-opened in order: landing, register, chat, eligibility, documents, dashboard
- [ ] Mic tested for voice segment; room noise assessed
- [ ] Backup video cued; USB stick in pocket

**5 minutes before:**
- [ ] Close all notifications (Do Not Disturb on laptop + phone)
- [ ] Login sessions active (citizen + officer), tokens not expired
- [ ] Hotspot ready as network fallback
- [ ] Water; breathe; you've got this.
