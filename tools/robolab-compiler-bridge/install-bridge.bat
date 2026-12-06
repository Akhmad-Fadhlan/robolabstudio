@echo off
setlocal
title Instalasi RoboLab Compiler Bridge

set "SRC_DIR=%~dp0"
if "%SRC_DIR:~-1%"=="\" set "SRC_DIR=%SRC_DIR:~0,-1%"
set "DEST_DIR=%LOCALAPPDATA%\RoboLabCompilerBridge"

echo Menyiapkan RoboLab Compiler Bridge di %DEST_DIR% ...
if not exist "%DEST_DIR%" mkdir "%DEST_DIR%"

if /i not "%SRC_DIR%"=="%DEST_DIR%" (
    echo Menyalin berkas toolchain dan pustaka...
    xcopy "%SRC_DIR%\*" "%DEST_DIR%\" /E /I /Y /Q >nul
)

echo Membuat pintasan Desktop...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\RoboLab Compiler Bridge.lnk'); $s.TargetPath = '%DEST_DIR%\start-bridge.bat'; $s.WorkingDirectory = '%DEST_DIR%'; if (Test-Path '%DEST_DIR%\robolab.ico') { $s.IconLocation = '%DEST_DIR%\robolab.ico,0' }; $s.Description = 'RoboLab Studio Compiler Bridge'; $s.Save()" >nul 2>&1

echo Menjalankan RoboLab Compiler Bridge...
start "RoboLab Compiler Bridge" "%DEST_DIR%\start-bridge.bat"

echo Instalasi selesai. Pintasan tersedia di Desktop.
timeout /t 2 >nul
