# JanMitra AI — Frontend

Next.js 15 (App Router) + React 19 + TypeScript frontend for **JanMitra AI** —
"Your AI Companion for Government Services".

Making Government Services Accessible, Intelligent & Inclusive for Every Citizen.

## Stack

- **Next.js 15** (App Router) · **React 19** · **TypeScript** (strict)
- **Tailwind CSS v3.4** with hand-rolled shadcn-style components (design tokens in `src/app/globals.css`)
- **framer-motion** (landing animations, chat bubbles)
- **@tanstack/react-query** (server state) · **zustand** (auth/UI stores, persisted)
- **next-themes** (dark mode, class strategy) · **lucide-react** (icons) · **recharts** (admin charts)
- **Web Speech API** for voice input (STT) and read-aloud (TTS) in 10 Indian languages
- Fonts: **Inter + Noto Sans Devanagari** via `next/font`

## Getting started

```bash
cd frontend
npm install
cp .env.example .env.local   # point NEXT_PUBLIC_API_URL at the backend
npm run dev                  # http://localhost:3000
```

The backend is expected at `http://localhost:8000/api/v1` by default
(`NEXT_PUBLIC_API_URL` overrides). Start the FastAPI backend first.

### Demo accounts (after DB seed)

| Role    | Email               | Password    |
| ------- | ------------------- | ----------- |
| Citizen | demo@janmitra.ai    | Demo@123    |
| Admin   | admin@janmitra.ai   | Admin@123   |
| Officer | officer@janmitra.ai | Officer@123 |

Registration uses a demo OTP: **123456** (prefilled automatically).

## Routes

| Route              | Description                                            |
| ------------------ | ------------------------------------------------------ |
| `/`                | Landing page (hero, features, how-it-works, CTA)       |
| `/login`           | Email + password login                                 |
| `/register`        | Register → OTP verification → auto-login               |
| `/dashboard`       | Citizen dashboard (recommendations, completeness meter)|
| `/chat`            | RAG AI chat — voice, TTS, sources, session history     |
| `/schemes`         | Scheme explorer (filters, pagination)                  |
| `/schemes/[id]`    | Scheme detail (benefits, criteria, docs, bookmark)     |
| `/eligibility`     | Eligibility checker form → matched schemes             |
| `/documents`       | Document vault — OCR upload + extracted fields         |
| `/notifications`   | Notification center (mark read)                        |
| `/profile`         | Profile & eligibility preferences                      |
| `/admin`           | Admin/officer analytics (stat cards, charts, users)    |

## Structure

```
src/
├── app/                 # App Router routes ((auth) and (app) groups)
├── components/
│   ├── ui/              # button, card, input, badge, skeleton primitives
│   └── shared/          # navbar, footer, app shell, logo, toggles
├── hooks/               # use-voice (STT/TTS), use-lang (i18n)
├── lib/                 # api.ts (fetch + auto-refresh), i18n.ts, utils.ts
├── store/               # zustand: auth (persisted), ui, toast
└── types/               # API response types
```

## Design system

Exact palette from `docs/07_UIUX_Documentation.md` is wired as CSS variables in
`src/app/globals.css` and mapped to semantic Tailwind tokens in `tailwind.config.ts`:
primary green `#7aa95d` (hover `#395b39`, deep `#273f27`, light `#beddb0`), accent
orange `#ec8e39`, AI purple `#8347ed`, plus grey/lime/brown/pink/yellow/light-blue
support families. Light mode: bg `#faf9f7`, surface `#ffffff`/`#f2f1ef`; dark mode
(class `.dark`): bg `#161616`, surface `#232323`/`#2c2c2c`, borders `#363636`.

## Scripts

- `npm run dev` — dev server
- `npm run build` — production build
- `npm run start` — serve the production build
- `npm run typecheck` — `tsc --noEmit`
