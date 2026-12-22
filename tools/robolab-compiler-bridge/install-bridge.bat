@echo off
setlocal
title Instalasi RoboLab Compiler Bridge

set "SRC_DIR=%~dp0"
if "%SRC_DIR:~-1%"=="\" set "SRC_DIR=%SRC_DIR:~0,-1%"
set "DEST_DIR=%LOCALAPPDATA%\RoboLabCompilerBridge"

echo Menyiapkan RoboLab Compiler Bridge di %DEST_DIR% ...
if not exist "%DEST_DIR%" mkdir "%DEST_DIR%"

if exist "%DEST_DIR%\stop-bridge.bat" (
    call "%DEST_DIR%\stop-bridge.bat" >nul 2>&1
)

if /i not "%SRC_DIR%"=="%DEST_DIR%" (
    echo Menyalin berkas toolchain dan pustaka...
    xcopy "%SRC_DIR%\*" "%DEST_DIR%\" /E /I /Y /Q >nul
)

if exist "%DEST_DIR%\bin\arduino-cli.exe" (
    echo Mendaftarkan indeks board ESP8266 ^& ESP32...
    "%DEST_DIR%\bin\arduino-cli.exe" config init --overwrite >nul 2>&1
    "%DEST_DIR%\bin\arduino-cli.exe" config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json https://espressif.github.io/arduino-esp32/package_esp32_index.json >nul 2>&1
)

echo Membuat pintasan Desktop...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\RoboLab Compiler Bridge.lnk'); $s.TargetPath = '%DEST_DIR%\start-bridge.bat'; $s.WorkingDirectory = '%DEST_DIR%'; if (Test-Path '%DEST_DIR%\robolab.ico') { $s.IconLocation = '%DEST_DIR%\robolab.ico,0' }; $s.Description = 'RoboLab Studio Compiler Bridge'; $s.Save()" >nul 2>&1

echo Menjalankan RoboLab Compiler Bridge...
start "RoboLab Compiler Bridge" "%DEST_DIR%\start-bridge.bat"

echo Instalasi selesai. Pintasan tersedia di Desktop.
timeout /t 2 >nul
