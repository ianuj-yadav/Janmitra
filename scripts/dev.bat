@echo off
REM JanMitra AI - local development launcher for Windows
REM Usage: scripts\dev.bat          (from the repo root)
REM        scripts\dev.bat seed     (also seed demo data first)
cd /d "%~dp0.."

if "%1"=="seed" (
  set PYTHONPATH=ai-engine
  python scripts\seed.py
)

start "JanMitra backend" cmd /k "cd /d %cd% && set PYTHONPATH=ai-engine && python -m uvicorn backend.app.main:app --reload --port 8000"

cd frontend
if not exist node_modules npm install --no-audit --no-fund
start "JanMitra frontend" cmd /k "cd /d %cd% && npm run dev"

echo.
echo   Frontend  http://localhost:3000
echo   Backend   http://localhost:8000/docs
echo   Demo login: demo@janmitra.ai / Demo@123   (admin: admin@janmitra.ai / Admin@123)
echo.
