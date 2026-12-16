#!/usr/bin/env bash
set -e
echo "============================================================"
echo " SeismoPulse Next.js + ObsPy Backend (Ende Earthquake M7.7)"
echo "============================================================"

if [ ! -d ".venv" ]; then
  echo "[1/4] Membuat Python virtual environment..."
  python3 -m venv .venv
fi
source .venv/bin/activate
echo "[2/4] Memasang dependensi Python (ObsPy, FastAPI, SciPy)..."
pip install -r backend/requirements.txt

if [ ! -d "node_modules" ]; then
  echo "[3/4] Memasang dependensi Next.js (npm install)..."
  npm install
fi

echo "[4/4] Menjalankan Backend FastAPI (8000) & Frontend Next.js (3000)..."
uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!
trap "kill $BACKEND_PID 2>/dev/null || true" EXIT

sleep 2
npm run dev
