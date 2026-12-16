@echo off
echo ============================================================
echo  SeismoPulse browser-only dashboard
echo ============================================================
echo.

if not exist "node_modules" (
    echo Memasang dependensi Next.js...
    call npm install
    if errorlevel 1 exit /b 1
)

call npm run dev
