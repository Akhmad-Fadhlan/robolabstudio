@echo off
setlocal
title RoboLab Studio - Install Local Compiler Bridge
color 0B
echo ===============================================================================
echo    ROBOLAB STUDIO - INSTALASI LOCAL COMPILER BRIDGE (AMAN ^& PORTABLE)
echo ===============================================================================
echo.

set "SRC_DIR=%~dp0"
set "DEST_DIR=%LOCALAPPDATA%\RoboLabCompilerBridge"

echo [1/3] Menyiapkan direktori %DEST_DIR% ...
if not exist "%DEST_DIR%" mkdir "%DEST_DIR%"

echo [2/3] Menyalin file Compiler Bridge (arduino-cli + C++ Libraries)...
xcopy "%SRC_DIR%*" "%DEST_DIR%\" /E /I /Y /Q >nul

echo [3/3] Membuat pintasan Desktop "RoboLab Compiler Bridge"...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\RoboLab Compiler Bridge.lnk'); $s.TargetPath = '%DEST_DIR%\start-bridge.bat'; $s.WorkingDirectory = '%DEST_DIR%'; $s.Description = 'Jalankan RoboLab Studio Local Compiler Bridge'; $s.Save()" >nul 2>&1

echo.
echo [INFO] Menyalakan RoboLab Compiler Bridge...
start "RoboLab Compiler Bridge" "%DEST_DIR%\start-bridge.bat"

echo.
echo ===============================================================================
echo  SELESAI! Pintasan "RoboLab Compiler Bridge" tersedia di Desktop Anda.
echo  - 100%% Aman (Tanpa EXE kustom / dropper, menggunakan Node.js ^& Arduino CLI resmi)
echo  - Buka RoboLab Studio di browser, status compiler otomatis menjadi Aktif.
echo ===============================================================================
echo.
timeout /t 4
