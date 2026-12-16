@echo off
echo ============================================================
echo  SeismoPulse Next.js + ObsPy Backend (Ende Earthquake M7.7)
echo ============================================================
echo.

if not exist ".venv" (
    echo [1/4] Membuat Python virtual environment...
    python -m venv .venv
)
call .venv\Scripts\activate
echo [2/4] Memasang dependensi Python (ObsPy, FastAPI, SciPy)...
pip install -r backend\requirements.txt

if not exist "node_modules" (
    echo [3/4] Memasang dependensi Next.js (npm install)...
    call npm install
)

echo [4/4] Menjalankan Backend FastAPI (port 8000) & Frontend Next.js (port 3000)...
start "ObsPy FastAPI Backend" cmd /k "call .venv\Scripts\activate && uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000"
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"
call npm run dev
