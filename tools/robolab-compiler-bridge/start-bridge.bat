@echo off
setlocal enabledelayedexpansion
title RoboLab Studio - Compiler Bridge (Port 3001)

color 0B
cls
echo =====================================================================
echo       ROBOLAB STUDIO -- LOCAL COMPILER BRIDGE v1.4
echo       Menghubungkan RoboLab Web dengan Kompiler Hardware Native
echo =====================================================================
echo.

cd /d "%~dp0"

set "NODE_CMD="
for /f "delims=" %%I in ('where node 2^>nul') do (
    if not defined NODE_CMD set "NODE_CMD=%%I"
)
if not defined NODE_CMD if exist "%~dp0node\node.exe" set "NODE_CMD=%~dp0node\node.exe"
if not defined NODE_CMD if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_CMD=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_CMD if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_CMD=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_CMD if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_CMD=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_CMD if exist "C:\nvm4w\nodejs\node.exe" set "NODE_CMD=C:\nvm4w\nodejs\node.exe"

if not defined NODE_CMD (
    echo [!] Node.js belum terpasang di laptop ini.
    where winget >nul 2>&1
    if !ERRORLEVEL! EQU 0 (
        echo [INFO] Menginstal Node.js LTS resmi dari OpenJS via Windows winget...
        winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
        if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_CMD=%ProgramFiles%\nodejs\node.exe"
        if not defined NODE_CMD if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_CMD=%LOCALAPPDATA%\Programs\nodejs\node.exe"
    )
)

if not defined NODE_CMD (
    echo.
    echo [X] Node.js tidak ditemukan di sistem.
    echo     Silakan instal Node.js LTS resmi dari: https://nodejs.org
    echo     Setelah instalasi selesai, jalankan kembali start-bridge.bat.
    echo.
    pause
    exit /b 1
)

if not exist "%~dp0compile-server.cjs" (
    echo [X] File compile-server.cjs tidak ditemukan di folder ini.
    echo     Ekstrak ulang semua isi file ZIP RoboLab Compiler Bridge terlebih dahulu.
    pause
    exit /b 1
)

echo [1/3] Memeriksa komponen toolchain Arduino...
if exist "bin\arduino-cli.exe" (
    echo       * Arduino CLI : Tersedia (lokal^)
) else (
    echo       * Arduino CLI : Menggunakan PATH sistem
)

echo [2/3] Memeriksa pustaka C++ (Blynk, WiFi, Sensor, Servo^)...
if exist "arduino-data\libraries\Blynk" (
    echo       * Pustaka Lokal: Tersedia
)

echo [3/3] Memulai server compiler bridge di http://127.0.0.1:3001 ...
echo       (Jika port 3001 terpakai, otomatis pindah ke port 3002-3010^)
echo       Jangan tutup jendela ini selama Anda mengompilasi/upload dari browser.
echo.

set "ROBOLAB_COMPILE_PORT=3001"
"%NODE_CMD%" "%~dp0compile-server.cjs"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [!] Server berhenti dengan kode %ERRORLEVEL%.
    echo     Pastikan tidak diblokir firewall / antivirus dan coba jalankan lagi.
    pause
)
