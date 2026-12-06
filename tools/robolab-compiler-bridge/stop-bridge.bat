@echo off
setlocal
if /i not "%~1"=="--quiet" echo Menghentikan RoboLab Compiler Bridge...
powershell -NoProfile -Command "foreach ($p in 3001..3010) { try { Invoke-RestMethod -Uri \"http://127.0.0.1:$p/api/shutdown\" -Method Post -TimeoutSec 1 | Out-Null } catch {} }" >nul 2>&1
if /i not "%~1"=="--quiet" (
    echo Layanan telah dihentikan.
    timeout /t 2 >nul
)
