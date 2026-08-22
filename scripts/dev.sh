#!/usr/bin/env bash
# JanMitra AI — local development launcher (backend on :8000, frontend on :3000)
# Usage: bash scripts/dev.sh          (from the repo root)
#        bash scripts/dev.sh seed     (also run scripts/seed.py first)
set -e
cd "$(dirname "$0")/.."

if [ "$1" = "seed" ]; then
  PYTHONPATH=ai-engine python scripts/seed.py
fi

# Backend (FastAPI) — seeded automatically on first boot
PYTHONPATH=ai-engine python -m uvicorn backend.app.main:app --reload --port 8000 &
BACKEND_PID=$!

# Frontend (Next.js)
cd frontend
if [ ! -d node_modules ]; then npm install --no-audit --no-fund; fi
npm run dev &
FRONTEND_PID=$!

trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null' EXIT
echo ""
echo "  Frontend  http://localhost:3000"
echo "  Backend   http://localhost:8000/docs"
echo "  Demo login: demo@janmitra.ai / Demo@123  (admin: admin@janmitra.ai / Admin@123)"
echo ""
wait
