# JanMitra AI — UI/UX Documentation

**Version:** 1.0
**Last Updated:** 2026-08-21
**Scope:** Design system, information architecture, user flows, wireframes, accessibility, and responsive strategy for the JanMitra AI citizen + admin experience.

---

## Table of Contents

1. [Design Principles](#1-design-principles)
2. [Information Architecture (Sitemap)](#2-information-architecture-sitemap)
3. [User Flows](#3-user-flows)
4. [Wireframes](#4-wireframes)
5. [Design System](#5-design-system)
6. [Color Palette & Semantic Usage](#6-color-palette--semantic-usage)
7. [Typography](#7-typography)
8. [Components](#8-components)
9. [Responsive Design](#9-responsive-design)
10. [Accessibility](#10-accessibility)
11. [Dark Mode](#11-dark-mode)

---

## 1. Design Principles

JanMitra AI serves a wide spectrum of users — from a first-time smartphone user in rural India to a district-level government officer. The design language therefore follows five principles:

1. **Bhasha-First (Language first):** Every screen defaults to the user's chosen Indic language; no screen is English-only. Text is never embedded in images.
2. **Trust & Familiarity:** The green primary (#7aa95d) evokes Indian agricultural identity and government-adjacent trust; layout conventions follow common Indian govt portals (MyGov, UMANG) so users transfer prior learning.
3. **Low-Bandwidth Tolerance:** Minimal decorative imagery, skeleton loaders, text-first content, offline-tolerant chat history cache.
4. **One Primary Action per Screen:** Every view has exactly one dominant CTA (orange accent) — e.g., "Check Eligibility", "Ask JanMitra", "Upload".
5. **Forgiving Input:** Voice, camera (OCR), and autocomplete are first-class input modes alongside typing, because typing proficiency cannot be assumed.

---

## 2. Information Architecture (Sitemap)

```
JanMitra AI
│
├── /                              Landing Page (public)
│   ├── #features                  AI Chat, Eligibility, OCR, Voice
│   ├── #how-it-works
│   ├── #schemes-preview
│   └── #faq
│
├── /login                         Login (mobile OTP / email + password)
├── /register                      Registration (citizen)
├── /forgot-password
│
├── /dashboard                     Citizen Dashboard (auth)
│   ├── /schemes                   Scheme Explorer
│   │   ├── /schemes/[id]          Scheme Detail (eligibility, docs, apply)
│   │   └── /schemes/saved         Saved Schemes
│   ├── /chat                      AI Chat (RAG assistant)
│   │   └── /chat/[sessionId]      Specific conversation
│   ├── /documents                 Document Upload & Vault
│   │   └── /documents/[docId]     Document detail (OCR result)
│   ├── /eligibility               Eligibility Checker (wizard)
│   ├── /applications              My Applications / form-fill drafts
│   ├── /notifications             Notification Center
│   ├── /profile                   Profile & Preferences
│   │   ├── /profile/language      Language & voice settings
│   │   └── /profile/security      Password, sessions
│   └── /help                      Help & Support
│
└── /admin                         Admin/Officer Console (role: admin|officer)
    ├── /admin                     Analytics Dashboard
    ├── /admin/users               User Management
    ├── /admin/schemes             Scheme Catalog Management
    ├── /admin/reports             Reports & Exports
    └── /admin/settings            System Settings
```

**Navigation model:**

- **Public:** Top nav with Language Switcher, Login, Register.
- **Citizen (auth):** Left sidebar on desktop → bottom tab bar (5 items: Home, Schemes, Chat, Documents, Profile) on mobile.
- **Admin:** Persistent left sidebar with grouped nav; full-width content area; role-based menu visibility.

---

## 3. User Flows

### 3.1 Registration Flow

```mermaid
flowchart TD
    A[Landing Page] -->|Tap Register| B[Register Screen]
    B --> C{Choose method}
    C -->|Mobile + OTP| D[Enter Mobile Number]
    D --> E[Receive OTP via SMS]
    E --> F{OTP valid?}
    F -->|No| D
    F -->|Yes| G[Select Language\nfrom 10 Indic languages]
    C -->|Email + Password| H[Enter Email + Password]
    H --> I[Email Verification Link]
    I --> J{Verified?}
    J -->|No| I
    J -->|Yes| G
    G --> K[Basic Profile:\nState, District, Age]
    K --> L[Optional: Upload ID\nfor OCR autofill]
    L --> M[Dashboard\nonboarding tips shown]
```

### 3.2 AI Chat Flow (RAG + Voice)

```mermaid
flowchart TD
    A[Dashboard] -->|Tap Ask JanMitra| B[Chat Screen]
    B --> C{Input mode}
    C -->|Text| D[Type query in\nchosen language]
    C -->|Voice| E[Hold mic button\nSpeech-to-Text]
    E --> D
    D --> F[Query sent to backend]
    F --> G[RAG pipeline:\nembed → pgvector search → context]
    G --> H{Confident answer?}
    H -->|Yes| I[Answer rendered\nwith scheme source links]
    H -->|No| J[Clarifying question\nor human-handoff card]
    I --> K{User action}
    K -->|Check eligibility| L[Eligibility Checker]
    K -->|Save scheme| M[Saved to /schemes/saved]
    K -->|Ask follow-up| D
    J --> D
    I --> N[Optional: answer read aloud\nText-to-Speech in user language]
```

### 3.3 Eligibility Check Flow

```mermaid
flowchart TD
    A[Scheme Detail Page] -->|Tap Check Eligibility| B[Eligibility Wizard]
    A2[Chat answer card] -->|Tap Check Eligibility| B
    B --> C[Step 1: autofill from profile]
    C --> D[Step 2: confirm/enter\nincome, category, occupation]
    D --> E[Step 3: documents held?]
    E --> F[Eligibility Engine\nevaluates rules]
    F --> G{Result}
    G -->|Eligible| H[Green result card\n+ Apply CTA]
    G -->|Conditionally eligible| I[Orange result card\n+ missing criteria list]
    G -->|Not eligible| J[Red result card\n+ alternative schemes]
    H --> K[Form-Fill Assistant\nprefilled application]
    I --> L[Upload missing documents]
    J --> M[Scheme Explorer\nfiltered suggestions]
```

### 3.4 Document Upload Flow (OCR)

```mermaid
flowchart TD
    A[Documents Vault] -->|Tap Upload| B{Capture mode}
    B -->|Camera| C[Live camera capture\nwith edge guides]
    B -->|Gallery| D[Pick image/PDF]
    C --> E[Auto crop & glare check]
    D --> E
    E --> F[Select document type\nAadhaar, PAN, ration card...]
    F --> G[Upload → OCR pipeline]
    G --> H{OCR confidence}
    H -->|High| I[Extracted fields shown\nfor user confirmation]
    H -->|Low| J[Manual entry form\nwith image side-by-side]
    I --> K[User verifies & saves]
    J --> K
    K --> L[Document stored encrypted\nin vault, profile autofill enabled]
    L --> M[Notification:\nDocument verified]
```

---

## 4. Wireframes

### 4.1 Landing Page (Desktop)

```
+--------------------------------------------------------------------------------+
| [Logo JanMitra AI]  Features  How it works  Schemes  FAQ   [EN ▾]  [Login] [Register] |
+--------------------------------------------------------------------------------+
|                                                                                |
|   "Your AI guide to every                                     +-----------+    |
|    government scheme"                                         |  Chat UI  |    |
|   Subheading in selected Indic language                       |  preview  |    |
|                                                                |  (motion) |    |
|   [ Ask JanMitra ]  [ Explore Schemes ]                       +-----------+    |
|                                                                                |
+--------------------------------------------------------------------------------+
|  FEATURE CARDS (4-across)                                                      |
|  +-----------+  +-----------+  +-----------+  +-----------+                    |
|  | AI Chat   |  | Eligibili |  | OCR Upload|  | Voice in  |                    |
|  | (RAG)     |  | ty Engine |  |           |  | 10 langs  |                    |
|  +-----------+  +-----------+  +-----------+  +-----------+                    |
+--------------------------------------------------------------------------------+
|  HOW IT WORKS:  1. Ask  →  2. Check eligibility  →  3. Upload docs  →  4. Apply |
+--------------------------------------------------------------------------------+
|  SCHEME PREVIEW: horizontal scroll cards (PM-Kisan, Ayushman, Scholarship...)   |
+--------------------------------------------------------------------------------+
|  FAQ accordion                       |  Language strip: বাং বাংলা தமிழ் తెలుగు मराठी |
+--------------------------------------------------------------------------------+
|  Footer: About | Privacy | Terms | Contact | Accessibility Statement            |
+--------------------------------------------------------------------------------+
```

### 4.2 Citizen Dashboard (Desktop)

```
+--------+---------------------------------------------------------------------+
| SIDEBAR|  Good morning, Ramesh                    [bell 🔔 3]  [EN ▾] [avatar]|
|        +---------------------------------------------------------------------+
| 🏠 Home|  +---------------+  +---------------+  +---------------+             |
| 📋 Sch |  | Eligible       |  | Documents     |  | Applications  |             |
| 💬 Chat|  | schemes: 6     |  | verified: 3/5 |  | in progress: 1|             |
| 📄 Docs|  +---------------+  +---------------+  +---------------+             |
| 👤 Prof|                                                                     |
| 🔔 Notf|  +---------------------------------------------------------------+  |
|        |  | ASK JANMITRA                                   [mic] [send ➤] |  |
|        |  |  "Ask anything about schemes in your language..."             |  |
|        |  +---------------------------------------------------------------+  |
|        |                                                                     |
|        |  RECOMMENDED FOR YOU                                                |
|        |  [PM-Kisan card] [Ayushman card] [Scholarship card]  → see all     |
|        |                                                                     |
|        |  PENDING ACTIONS                                                    |
|        |  ⚠ Upload income certificate to complete 2 applications             |
+--------+---------------------------------------------------------------------+
```

### 4.3 AI Chat

```
+---------------------------------------------+---------------------------+
| ← Back   Conversation: PM-Kisan    [EN ▾] ☰ |  SOURCES (collapsible)   |
+---------------------------------------------+---------------------------+
|                                             |  * pmkisan.gov.in FAQ    |
|  [Bot] नमस्ते! मैं जनमित्र AI हूँ।        |  * Scheme doc v2026-02   |
|  आप किस योजना के बारे में जानना चाहते हैं? |  * State agri portal     |
|                                             |---------------------------|
|  [User] मेरी उम्र 41 है, क्या मैं         |  QUICK ACTIONS:           |
|  PM-Kisan का लाभ ले सकता हूँ?              |  [Check Eligibility]      |
|                                             |  [Save Scheme]            |
|  [Bot] जी हाँ! आप पात्र हो सकते हैं।      |  [Upload Documents]       |
|  अपेक्षित शर्तें: ...                      |---------------------------|
|        [✓ Check Eligibility] [⤓ Save]       |  FEEDBACK: 👍 👎          |
|                                             |---------------------------|
|  [User voice ▂▃▅▂▃ ●●●] (transcribing...)   |                           |
+---------------------------------------------+---------------------------+
| [ 🎤 Hold to speak ]   [Type message...    ]              [attach 📎] [➤] |
+---------------------------------------------+---------------------------+
```

### 4.4 Scheme Explorer

```
+---------------------------------------------------------------+
| Scheme Explorer                                                |
| [🔍 Search schemes...                    ] [EN ▾]             |
|                                                               |
| FILTERS (sidebar / chips on mobile):                          |
| ( ) Category:  [Agriculture] [Health] [Education] [Housing]   |
| ( ) Beneficiary: Farmer / Woman / Student / Senior citizen    |
| ( ) State: Central / [State ▾]                                |
| Sort by: [Relevance ▾]                                        |
+---------------------------------------------------------------+
| +-----------------------------------------------------------+ |
| | PM-Kisan Samman Nidhi              [CENTRAL] [Agriculture] | |
| | ₹6,000/year income support for landholding farmer families | |
| | Eligibility: ✓ you match 4/5 criteria                      | |
| | [View Details] [Check Eligibility]              [♡ Save]   | |
| +-----------------------------------------------------------+ |
| +-----------------------------------------------------------+ |
| | Ayushman Bharat PM-JAY            [CENTRAL] [Health]       | |
| | ...                                                        | |
| +-----------------------------------------------------------+ |
| [Load more / pagination]                                      |
+---------------------------------------------------------------+
```

### 4.5 Document Upload

```
+---------------------------------------------------------------+
| My Documents (3 of 5 verified)                                |
+---------------------------------------------------------------+
| DOCUMENT LIST:                                                |
| [✓] Aadhaar Card        verified   12 Jan 2026   [view] [⋯]   |
| [✓] PAN Card            verified   03 Feb 2026   [view] [⋯]   |
| [!] Income Certificate  low OCR    12 Feb 2026   [fix]  [⋯]   |
| [ ] Ration Card         — not added —                        |
+---------------------------------------------------------------+
| +-----------------------------------------------------------+ |
| |                    UPLOAD NEW DOCUMENT                     | |
| |                                                           | |
| |              [ 📷 Camera ]     [ 🖼 Gallery ]              | |
| |                                                           | |
| |   Accepted: JPG, PNG, PDF · max 10MB                       | |
| |   Document type: [Aadhaar ▾]                               | |
| +-----------------------------------------------------------+ |
+---------------------------------------------------------------+
| OCR REVIEW (after upload):                                    |
| +-------------+  Name:      RAMESH KUMAR      [✓]            |
| | [document   |  ID number: XXXX-XXXX-1234   [✓]             |
| |  preview]   |  DOB:       14/08/1984       [edit ✎]        |
| +-------------+  Confidence: 94%                              |
|                 [ Save Document ]   [ Re-scan ]               |
+---------------------------------------------------------------+
```

### 4.6 Admin — Analytics

```
+--------+---------------------------------------------------------------+
| ADMIN  |  Analytics                    Period: [Last 30 days ▾] [⤓]  |
|        +---------------------------------------------------------------+
| Analys | +----------+ +----------+ +----------+ +----------+          |
| Users  | | Active   | | Chat     | | Eligibi- | | Doc      |          |
| Schemes| | users    | | queries  | | lity     | | uploads  |          |
| Reports| | 12,480   | | 45.2k    | | checks   | | 8.9k     |          |
|        | | ▲ 8%     | | ▲ 12%    | | 23.1k    | | ▲ 5%     |          |
|        | +----------+ +----------+ +----------+ +----------+          |
|        |                                                               |
|        | +-----------------------------+ +---------------------------+ |
|        | | CHAT VOLUME (line chart)    | | TOP QUERIED SCHEMES (bar) | |
|        | |   /\    /\                 | | pmkisan     ████████ 8.1k  | |
|        | |  /  \  /  \  /              | | ayushman    ██████ 6.4k    | |
|        | | /    \/    \/               | | scholarship █████ 5.2k     | |
|        | +-----------------------------+ +---------------------------+ |
|        | +-----------------------------+ +---------------------------+ |
|        | | LANGUAGE DISTRIBUTION (donut)| | ELIGIBILITY FUNNEL        | |
|        | | hi 34% bn 18% ta 12% ...    | | checked → eligible → apply| |
|        | +-----------------------------+ +---------------------------+ |
+--------+---------------------------------------------------------------+
```

---

## 5. Design System

Stack: **Tailwind CSS v4 + shadcn/ui + Framer Motion**. Design tokens are defined once as CSS variables and consumed by Tailwind and shadcn/ui primitives so that theming (light/dark, future state themes) never requires component changes.

### `globals.css` + `tailwind.config.ts` token wiring

```css
/* app/globals.css — token layer (Tailwind v4 @theme) */
@theme {
  /* — Brand: green — */
  --color-brand-50:  #beddb0;
  --color-brand-100: #a3c88d;
  --color-brand-300: #7aa95d;   /* PRIMARY */
  --color-brand-600: #5c7a45;
  --color-brand-700: #395b39;
  --color-brand-900: #273f27;   /* dark brand / dark surfaces accent */

  /* — Accent: orange — */
  --color-accent-300: #ec8e39;  /* PRIMARY ACCENT (CTAs) */
  --color-accent-400: #e37830;
  --color-accent-600: #cd5f29;
  --color-accent-800: #b13f21;

  /* — Info: blue — */
  --color-info-300:  #347aea;
  --color-info-500:  #1c47c6;
  --color-info-700:  #1e4ba3;   /* deep blue */
  --color-info-900:  #041162;

  /* — Semantic: success green — */
  --color-success-100: #beddb0;
  --color-success-300: #7aa95d;
  --color-success-600: #395b39;

  /* — Semantic: warning yellow — */
  --color-warning-100: #f5e06d;
  --color-warning-300: #f0cf47;
  --color-warning-400: #eabe41;
  --color-warning-500: #e5b23e;

  /* — Semantic: danger red — */
  --color-danger-300: #a52020;  /* PRIMARY ERROR */
  --color-danger-500: #8e0300;
  --color-danger-700: #76150c;
  --color-danger-900: #5a0e07;

  /* — Surfaces: white family (light) — */
  --color-surface-base:   #f6f6f6;
  --color-surface-raised: #faf9f7;  /* cards */
  --color-surface-sunken: #f2f1ef;  /* wells, inputs */

  /* — Surfaces: black family (dark mode / text) — */
  --color-ink-900: #161616;  /* primary text + dark bg */
  --color-ink-700: #232323;  /* dark card */
  --color-ink-500: #2c2c2c;  /* dark surface */
  --color-ink-300: #363636;  /* dark border */

  /* — Neutrals: grey — */
  --color-neutral-100: #d4d5d9;
  --color-neutral-300: #b3b5ba;
  --color-neutral-500: #94969b;
  --color-neutral-700: #6b6e71;

  /* — Support families — */
  --color-purple-300: #b084f7; --color-purple-500: #8347ed;
  --color-purple-700: #6b31d9; --color-purple-800: #582dca;
  --color-lb-100: #cdaee7; --color-lb-200: #b5cee5;
  --color-lb-300: #9eb8d2; --color-lb-500: #6d8cbe;
  --color-lime-100: #c3cda0; --color-lime-300: #b2c176;
  --color-lime-600: #89994c; --color-lime-800: #5c642a;
  --color-brown-100: #c4af93; --color-brown-500: #83664b;
  --color-brown-700: #5c4134; --color-brown-900: #301e14;
  --color-pink-100: #f6cae5; --color-pink-300: #f1abd6;
  --color-pink-500: #e978c2; --color-pink-700: #da3473;

  /* — Radius & shadows — */
  --radius-card: 12px;
  --radius-pill: 9999px;
  --shadow-card: 0 1px 3px rgb(22 22 22 / 0.08), 0 4px 12px rgb(22 22 22 / 0.06);
  --shadow-pop:  0 8px 24px rgb(22 22 22 / 0.14);
}
```

```ts
// tailwind.config.ts — semantic aliases over tokens (shadcn/ui compatible)
import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary:   { DEFAULT: "#7aa95d", foreground: "#faf9f7", dark: "#273f27" },
        accent:    { DEFAULT: "#ec8e39", foreground: "#161616", hover: "#e37830", pressed: "#cd5f29" },
        destructive:{ DEFAULT: "#a52020", foreground: "#f6f6f6", hover: "#8e0300" },
        info:      { DEFAULT: "#1e4ba3", light: "#347aea" },
        success:   { DEFAULT: "#395b39", light: "#7aa95d", tint: "#beddb0" },
        warning:   { DEFAULT: "#e5b23e", tint: "#f5e06d", text: "#5c4134" },
        background:  { light: "#f6f6f6", dark: "#161616" },
        card:        { light: "#faf9f7", dark: "#232323" },
        muted:       { light: "#f2f1ef", dark: "#2c2c2c" },
        border:      { light: "#d4d5d9", dark: "#363636" },
        ring:        "#7aa95d",
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Devanagari", "Noto Sans", "system-ui", "sans-serif"],
      },
    },
  },
} satisfies Config;
```

**Motion tokens (Framer Motion):**

| Token | Value | Usage |
|---|---|---|
| `duration-fast` | 150ms | Button press, toggles |
| `duration-base` | 250ms | Card enter, accordion |
| `duration-slow` | 400ms | Page transitions, chat bubble stagger |
| `ease-out-quart` | `cubic-bezier(0.25, 1, 0.5, 1)` | Default |
| `stagger-chat` | 60ms per bubble | Chat history hydration |

Motion must honor `prefers-reduced-motion` (see §10).

---

## 6. Color Palette & Semantic Usage

### 6.1 Semantic mapping

| Semantic role | Token | Hex | Usage |
|---|---|---|---|
| **Primary / brand** | `primary` | `#7aa95d` | Primary buttons, active nav, links, focus ring, logo |
| Primary (dark) | `primary.dark` | `#273f27` | Hero sections, admin sidebar, footer |
| Primary (tint) | `success.tint` | `#beddb0` | Selected states, badges, eligibility "match" chips |
| Primary (deep) | `success` | `#395b39` | Success text on light, secondary success fill |
| **Accent / CTA** | `accent` | `#ec8e39` | The single dominant CTA per screen, mic button, highlights |
| Accent (hover/pressed) | `#e37830` / `#cd5f29` | | Interaction states |
| **Error / danger** | `destructive` | `#a52020` | Error banners, "not eligible", destructive actions, form errors |
| Error (deep) | `#8e0300` | | Hover, critical alerts |
| **Info** | `info` | `#1e4ba3` | Informational banners, tips, links in admin |
| Info (light) | `#347aea` | | Info icons, chart series |
| **Success** | `success.light` | `#7aa95d` | Verified badges, "eligible" result cards, toasts |
| **Warning** | `warning` | `#e5b23e` | "Conditionally eligible", expiring documents, pending actions |
| Warning (tint) | `#f5e06d` | | Warning chip backgrounds (with `#301e14` text) |
| **Surface (light)** | `background` | `#f6f6f6` | Page background |
| Surface raised | `card` | `#faf9f7` | Cards, modals, sheets |
| Surface sunken | `muted` | `#f2f1ef` | Inputs, wells, code blocks |
| **Surface (dark)** | `ink-900` | `#161616` | Dark page background, primary text on light |
| Dark card | `ink-700`/`ink-500` | `#232323`/`#2c2c2c` | Dark-mode cards/surfaces |
| Dark border | `ink-300` | `#363636` | Dark-mode borders, dividers |

### 6.2 Support families (data-viz & category coding)

| Family | Hexes | Usage |
|---|---|---|
| Grey | `#d4d5d9 #b3b5ba #94969b #6b6e71` | Grid lines, disabled states, secondary text |
| Purple | `#b084f7 #8347ed #6b31d9 #582dca` | AI/LLM features branding, chat "thinking" states, chart series 2 |
| Light blue | `#cdaee7 #b5cee5 #9eb8d2 #6d8cbe` | Translation feature accents, chart series 3, onboarding illustrations |
| Lime | `#c3cda0 #b2c176 #89994c #5c642a` | Agriculture category tag, chart series 4 |
| Brown | `#c4af93 #83664b #5c4134 #301e14` | Warm neutrals for illustration, warning text |
| Pink | `#f6cae5 #f1abd6 #e978c2 #da3473` | Women-focused scheme tags, chart series 5 |
| Yellow | `#f5e06d #f0cf47 #eabe41 #e5b23e` | Warning family; star ratings |
| Blue | `#347aea #1c47c6 #1e4ba3 #041162` | Info family; verified-authority badges; admin charts |

**Rules:**

1. Never use raw palette hexes in components — always semantic tokens.
2. Orange accent is reserved: at most **one** accent-filled element per viewport.
3. Text on `#ec8e39` and `#f5e06d` must be `#161616` (dark ink), not white.
4. Status colors are never the *only* signal — always pair with icon + text label (see §10).

---

## 7. Typography

### 7.1 Font stack

```css
font-family:
  "Inter",                 /* Latin: numbers, English */
  "Noto Sans Devanagari",  /* हिन्दी, मराठी, नेपाली */
  "Noto Sans Bengali",     /* বাংলা */
  "Noto Sans Tamil",       /* தமிழ் */
  "Noto Sans Telugu",      /* తెలుగు */
  "Noto Sans Gujarati",    /* ગુજરાતી */
  "Noto Sans Kannada",     /* ಕನ್ನಡ */
  "Noto Sans Malayalam",   /* മലയാളം */
  "Noto Sans Gurmukhi",    /* ਪੰਜਾਬੀ */
  "Noto Sans Odia",        /* ଓଡ଼ିଆ */
  system-ui, sans-serif;
```

- Load via `next/font/google` with `display: swap`; subset Latin + Devanagari by default, lazy-load other script subsets on language switch.
- **Inter** for UI chrome/numbers; **Noto Sans** family for all Indic scripts (consistent x-height and matching weight range 400–800).
- Larger fallback metrics: Indic scripts render taller — all line-heights ≥ 1.5 for body text.

### 7.2 Type scale (1.25 major third, mobile-anchored)

| Token | Size / line-height | Weight | Usage |
|---|---|---|---|
| `display` | 40/48 → 56/64 (desktop) | 800 | Landing hero |
| `h1` | 30/38 → 36/44 | 700 | Page titles |
| `h2` | 24/32 | 700 | Section headings |
| `h3` | 20/28 | 600 | Card titles, wizard steps |
| `body-lg` | 17/28 | 400 | Chat messages, scheme descriptions |
| `body` | 15/24 | 400 | Default UI text |
| `body-sm` | 13/20 | 400 | Metadata, helper text |
| `caption` | 12/16 | 500 | Labels, badges |
| `mono` | 13/20 | 400 | ID numbers, OTP input (`font-variant-numeric: tabular-nums`) |

**Indic-specific rules:** never ALL-CAPS Devanagari (letter-spacing breaks matras); minimum body size for rural/low-literacy contexts is `body-lg` in chat; numerals follow the user's locale preference (Devanagari vs Arabic digits setting in Profile → Language).

---

## 8. Components

All primitives are **shadcn/ui** (Radix under the hood), themed with the tokens above.

### 8.1 Buttons

| Variant | Style | Usage |
|---|---|---|
| `primary` | bg `#7aa95d`, text `#faf9f7`, radius 10px, shadow-card | "Save", "Submit", nav actions |
| `accent` | bg `#ec8e39`, text `#161616` | "Ask JanMitra", "Check Eligibility", "Apply" |
| `secondary` | bg `#f2f1ef`, text `#273f27`, border `#d4d5d9` | "View Details", cancel |
| `destructive` | bg `#a52020`, text `#f6f6f6` | Delete document, revoke |
| `ghost` | transparent, text `#1e4ba3` | Inline links, table actions |
| `mic` | 56px circle, bg `#ec8e39`, pulsing ring while recording | Voice input |

Sizes: `sm` (h-8), `md` (h-10), `lg` (h-12, mobile tap minimum 44px target incl. padding). States: hover (darken one step), focus-visible (2px `#7aa95d` ring + 2px offset), disabled (`#b3b5ba` bg, `#6b6e71` text, `cursor-not-allowed`), loading (inline spinner, label persists).

### 8.2 Cards

- **Scheme card:** raised surface `#faf9f7`, radius 12px, top row = title + category tag (lime/pink/blue per category), body = 2-line description, footer = eligibility match chip (`#beddb0` bg, `#273f27` text) + Save (ghost) + Check Eligibility (accent).
- **Result card (eligibility):** left 4px status bar — green `#7aa95d` / yellow `#e5b23e` / red `#a52020`; icon + label always present.
- **Stat card (admin):** label (caption grey), value (h2, tabular-nums), delta chip (green/red with ▲▼ + %).

### 8.3 Chat bubbles

| Element | Style |
|---|---|
| User bubble | bg `#273f27`, text `#f6f6f6`, radius 14px (2px bottom-right), max-w 78%, right-aligned |
| Bot bubble | bg `#faf9f7`, border `#d4d5d9`, text `#161616`, left-aligned, avatar = 28px green circle |
| Streaming state | 3-dot pulse in purple `#8347ed` (AI thinking), aria-live="polite" |
| Source chips | Inline pill links, bg `#f2f1ef`, text `#1e4ba3` |
| Voice waveform | Animated bars in `#ec8e39` while recording; transcript preview with undo |
| Attachments | Thumbnail + filename chip above input |

Enter animation: `opacity 0→1, y 8→0, 250ms ease-out-quart`, stagger 60ms; `prefers-reduced-motion` → fade only.

### 8.4 Tables (admin: Users, Schemes, Reports)

shadcn `Table` + TanStack sorting/filtering. Header: bg `#273f27`, text `#f6f6f6`, caption-size. Zebra rows (`#faf9f7` / `#f2f1ef`). Row actions in overflow `⋯` menu. Status cells use pill badges (verified=green tint, pending=yellow tint, rejected=red tint). Sticky header on scroll; card-transforms to stacked rows below `md` breakpoint.

### 8.5 Modals & dialogs

shadcn `Dialog` / `Sheet`. Desktop: centered dialog, max-w 480px, bg `#faf9f7`, shadow-pop, radius 12px. Mobile: bottom sheet with drag handle. Destructive confirmation: red `#a52020` header icon, action button destructive variant, cancel is default focus. Focus trap + `Escape` close + return focus to trigger (Radix default).

### 8.6 Other shared components

- **Language switcher:** globe icon + native script names ("हिन्दी", "தமிழ்"…), never English-only labels.
- **OTP input:** 6 segmented mono boxes, auto-advance, paste-friendly, resend timer (30s).
- **Upload dropzone:** dashed border `#94969b`, active state border `#7aa95d`; progress bar in accent orange.
- **Toasts:** bottom-right (desktop) / top (mobile); success/success tint, error/destructive, warning/warning tint with `#301e14` text.
- **Notification bell:** badge count in `#a52020`; items grouped by day; unread dot `#ec8e39`.

---

## 9. Responsive Design

**Mobile-first:** all base styles target the smallest viewport; enhancements layer upward.

| Breakpoint | Tailwind | Target | Layout behavior |
|---|---|---|---|
| `xs` | 360px | Entry Android | Single column; 16px gutters; bottom tab bar |
| `sm` | 640px | Large phones | 2-col feature cards |
| `md` | 768px | Tablets | Sidebar appears (collapsible); chat gains source rail |
| `lg` | 1024px | Laptop | Fixed 240px sidebar; 4-col stat grids; admin charts 2-up |
| `xl` | 1280px | Desktop | Max content width 1280px centered; 3-col scheme grid |
| `2xl` | 1536px | Wide | Admin dashboard 4-col chart row |

Key adaptations:

- **Navigation:** sidebar < `md` collapses into bottom tab bar (5 items) + hamburger for secondary links.
- **Chat:** full-screen on mobile with persistent input bar above keyboard (`interactive-widget=resizes-content` viewport meta).
- **Tables:** horizontally scrollable with sticky first column; below `sm`, rows transform into definition-list cards.
- **Camera/OCR:** edge guides sized to viewport; capture button thumb-reachable bottom-center.
- **Images:** `next/image` AVIF/WebP; hero uses CSS gradients over photos for low bandwidth.
- **Touch targets:** minimum 44×44px everywhere; chat mic button 56px.

---

## 10. Accessibility (WCAG 2.1 AA)

**Targets:** WCAG 2.1 Level AA across all citizen flows; Level AAA contrast for body text where feasible.

### Contrast commitments (verified pairings)

| Foreground | Background | Ratio | Note |
|---|---|---|---|
| `#161616` | `#f6f6f6` / `#faf9f7` | ~15:1 | Body text |
| `#273f27` | `#beddb0` | ~7:1 | Eligibility chips |
| `#faf9f7` | `#7aa95d` | ~3.3:1 | Primary button — large text/bold only; for small button labels use `#273f27` bg variant |
| `#161616` | `#ec8e39` | ~8:1 | Accent CTA |
| `#f6f6f6` | `#a52020` | ~7:1 | Destructive |
| `#f6f6f6` | `#273f27` | ~11:1 | Dark surfaces, user bubbles |
| `#041162` | `#f5e06d` | ~10:1 | Warning text alternative (use `#301e14` or `#041162` on yellow, never white) |
| `#9eb8d2` | `#161616` | ~7:1 | Dark-mode secondary text |

**Rules & practices:**

1. **Never color alone (1.4.1):** every status pairs color + icon + text label.
2. **Keyboard (2.1.1):** all flows operable by keyboard; visible focus ring (`#7aa95d`, 2px offset) on every interactive element; skip-to-content link.
3. **Screen readers:** chat stream is `role="log"` with `aria-live="polite"`; OCR results announced as form with labels; charts have table fallbacks (`<figure>` + data table); icons decorative get `aria-hidden`.
4. **Language (3.1.1/3.1.2):** `lang` attribute updates with the language switcher per page and per chat message (`lang="hi"` on Hindi bubbles) so screen readers pronounce correctly.
5. **Reduced motion (2.3.3):** Framer Motion variants gated on `useReducedMotion()`; no parallax, no autoplaying carousels.
6. **Forms (3.3.1–3.3.3):** inline error text tied via `aria-describedby`, error summary at top, labels always visible (no placeholder-as-label).
7. **Voice-first inclusion:** every text input offers dictation; every answer offers TTS playback — accessibility and core product feature are the same thing.
8. **Target size (2.5.5, AAA-guided):** ≥44px.
9. **Testing:** axe-core in CI (jest-axe) + manual NVDA/TalkBack passes per release; contrast checked with custom palette tokens in Storybook.

---

## 11. Dark Mode

Strategy: `darkMode: "class"` with class toggled by `next-themes` (`system` default, user override in Profile). Dark surfaces use the black family anchored on **#161616**.

| Light token | Light value | Dark value | Note |
|---|---|---|---|
| `background` | `#f6f6f6` | `#161616` | Page |
| `card` | `#faf9f7` | `#232323` | Cards, dialogs |
| `muted` | `#f2f1ef` | `#2c2c2c` | Inputs, wells |
| `border` | `#d4d5d9` | `#363636` | Dividers |
| Foreground | `#161616` | `#f6f6f6` | Body text |
| Muted fg | `#6b6e71` | `#9eb8d2` | Secondary text |
| `primary` | `#7aa95d` | `#beddb0` (bg) / `#7aa95d` (borders) | Buttons: bg `#395b39`, text `#f6f6f6` |
| `accent` | `#ec8e39` | `#ec8e39`, text stays `#161616` | Unchanged — passes on both |
| `destructive` | `#a52020` | `#a52020` bg, `#f6f6f6` text | |
| Charts | full palette on white | families darkened one step on `#232323`; yellow → `#f0cf47` |

Rules: no pure white `#fff` anywhere in dark mode (use `#f6f6f6`); elevation communicated by surface step (`#161616` → `#232323` → `#2c2c2c`) not shadows; images/illustrations get `brightness(.9)` in dark; both themes must re-pass the §10 contrast matrix before merge.

---

*End of UI/UX Documentation.*
