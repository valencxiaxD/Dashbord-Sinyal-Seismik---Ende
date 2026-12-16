#!/usr/bin/env bash
set -euo pipefail

echo "SeismoPulse browser-only dashboard"

if [ ! -d "node_modules" ]; then
  echo "Memasang dependensi Next.js..."
  npm install
fi

npm run dev
