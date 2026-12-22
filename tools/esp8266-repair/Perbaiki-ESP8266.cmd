@echo off
setlocal EnableExtensions DisableDelayedExpansion
title RoboLab Studio - ESP8266
echo Perbaikan platform NodeMCU ESP8266 untuk RoboLab Studio
echo Tutup Compiler Bridge dan Arduino IDE. Hubungkan laptop ke internet.
echo Proses ini hanya memasang core dan menguji kompilasi, tanpa menulis ke board.
pause
set "CLI="
if defined ROBOLAB_ARDUINO_CLI if exist "%ROBOLAB_ARDUINO_CLI%" set "CLI=%ROBOLAB_ARDUINO_CLI%"
for %%F in (
 "%LOCALAPPDATA%\RoboLabCompilerBridge\bin\arduino-cli.exe"
 "%LOCALAPPDATA%\RoboLabBridge\bin\arduino-cli.exe"
 "%LOCALAPPDATA%\Programs\RoboLab Compiler Bridge\bin\arduino-cli.exe"
 "%LOCALAPPDATA%\Arduino15\arduino-cli.exe"
 "%ProgramFiles%\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
 "%LOCALAPPDATA%\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
 "%ProgramFiles%\Arduino CLI\arduino-cli.exe"
) do if not defined CLI if exist "%%~fF" set "CLI=%%~fF"
if not defined CLI for %%F in (arduino-cli.exe) do set "CLI=%%~$PATH:F"
if not defined CLI (
 echo Arduino CLI tidak ditemukan. Pilih arduino-cli.exe dari folder instalasi Bridge.
 set /p "CLI=Lokasi lengkap arduino-cli.exe tanpa tanda petik: "
)
if not defined CLI goto failed
if not exist "%CLI%" goto failed
set "INDEX=https://arduino.esp8266.com/stable/package_esp8266com_index.json"
set "ARDUINO_DIRECTORIES_DATA=%LOCALAPPDATA%\Arduino15"
if exist "%LOCALAPPDATA%\RoboLabBridge\arduino-data\" set "ARDUINO_DIRECTORIES_DATA=%LOCALAPPDATA%\RoboLabBridge\arduino-data"
if exist "%LOCALAPPDATA%\RoboLabCompilerBridge\arduino-data\" set "ARDUINO_DIRECTORIES_DATA=%LOCALAPPDATA%\RoboLabCompilerBridge\arduino-data"
if defined ROBOLAB_DATA_DIR set "ARDUINO_DIRECTORIES_DATA=%ROBOLAB_DATA_DIR%\arduino-data"
set "ARDUINO_DIRECTORIES_DOWNLOADS=%ARDUINO_DIRECTORIES_DATA%\staging"
set "ARDUINO_NETWORK_CONNECTION_TIMEOUT=600s"
echo Folder core "%ARDUINO_DIRECTORIES_DATA%"
echo [1/3] Mengunduh indeks Arduino dan ESP8266...
"%CLI%" core update-index --additional-urls "%INDEX%"
if errorlevel 1 goto failed
echo [2/3] Memasang core ESP8266...
"%CLI%" core install esp8266:esp8266 --additional-urls "%INDEX%"
if errorlevel 1 goto failed
echo [3/3] Menguji kompilasi NodeMCU. Tunggu sampai selesai...
"%CLI%" compile --fqbn esp8266:esp8266:nodemcuv2 --additional-urls "%INDEX%" "%~dp0UjiNodeMCU"
if errorlevel 1 goto failed
echo BERHASIL. Jalankan kembali Compiler Bridge dan unggah proyek di RoboLab Studio.
pause
exit /b 0
:failed
echo GAGAL. Periksa pesan di atas, koneksi internet, dan lokasi Arduino CLI.
pause
exit /b 1
