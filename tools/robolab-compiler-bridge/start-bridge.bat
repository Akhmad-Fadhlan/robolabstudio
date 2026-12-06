@echo off
setlocal enabledelayedexpansion
title RoboLab Compiler Bridge

cd /d "%~dp0"

set "OPEN_UI=1"
if /i "%~1"=="--no-open" set "OPEN_UI=0"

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
    echo Node.js belum terpasang di sistem ini.
    where winget >nul 2>&1
    if !ERRORLEVEL! EQU 0 (
        echo Mengunduh dan memasang Node.js LTS melalui winget...
        winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
        if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_CMD=%ProgramFiles%\nodejs\node.exe"
        if not defined NODE_CMD if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_CMD=%LOCALAPPDATA%\Programs\nodejs\node.exe"
    )
)

if not defined NODE_CMD (
    echo.
    echo Node.js tidak ditemukan. Silakan pasang Node.js LTS dari https://nodejs.org
    echo lalu jalankan kembali start-bridge.bat.
    echo.
    pause
    exit /b 1
)

if not exist "%~dp0compile-server.cjs" (
    echo File compile-server.cjs tidak ditemukan. Ekstrak ulang paket RoboLab Compiler Bridge.
    pause
    exit /b 1
)

set "ROBOLAB_COMPILE_PORT=3001"
set "ROBOLAB_OPEN_DASHBOARD=%OPEN_UI%"
"%NODE_CMD%" "%~dp0compile-server.cjs"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Layanan berhenti dengan kode %ERRORLEVEL%.
    pause
)
