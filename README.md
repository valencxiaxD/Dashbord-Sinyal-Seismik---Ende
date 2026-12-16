# SeismoPulse — Next.js Bento Grid Seismic Analysis Dashboard

Aplikasi full-stack **Next.js 14 (App Router, TypeScript, Tailwind CSS, Plotly.js)** dengan backend komputasi seismologi **Python FastAPI + ObsPy + SciPy** untuk analisis sinyal gempa Ende (**M 7.7**, stasiun `II.KAPI`, lokasi `00` & `10`).

## Struktur Folder
```text
seismic-nextjs-dashboard/
├── package.json
├── tsconfig.json
├── next.config.mjs
├── tailwind.config.ts
├── postcss.config.mjs
├── run_windows.bat
├── run_mac_linux.sh
├── data/
│   └── ende_signal_seismic.miniseed
├── backend/
│   ├── requirements.txt
│   ├── main.py
│   └── seismic_engine.py
└── src/
    ├── app/
    │   ├── layout.tsx
    │   ├── globals.css
    │   └── page.tsx
    ├── types/
    │   └── seismic.ts
    └── components/
        ├── Sidebar.tsx
        ├── HeaderBar.tsx
        ├── PlotlyChart.tsx
        ├── DataTable.tsx
        ├── OverviewBento.tsx
        └── AnalysisPages.tsx
```

## Cara Menjalankan (Otomatis 1 Langkah)
- **Windows:** Ekstrak ZIP, buka folder `seismic-nextjs-dashboard`, klik dua kali **`run_windows.bat`**.
- **macOS / Linux:**
  ```bash
  chmod +x run_mac_linux.sh
  ./run_mac_linux.sh
  ```
Lalu buka **`http://localhost:3000`** di browser.

## Cara Menjalankan Manual (2 Terminal)
**Terminal 1 — Backend Python (ObsPy):**
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```
**Terminal 2 — Frontend Next.js:**
```bash
npm install
npm run dev
```
