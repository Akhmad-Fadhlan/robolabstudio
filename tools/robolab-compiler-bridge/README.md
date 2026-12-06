# RoboLab Compiler Bridge

Layanan kompilasi dan unggah firmware lokal untuk [RoboLab Studio Web](https://robolabstudios.vercel.app).
Mendukung Arduino Uno, Nano, Mega, ESP32, dan ESP8266 di Windows, macOS, serta Linux.

## Windows (10 / 11)
- **Installer (.exe):** Jalankan `RoboLab-Compiler-Bridge-Setup.exe` dan ikuti panduan instalasi.
- **Paket Portabel (.zip):** Ekstrak ZIP lalu jalankan `start-bridge.bat` (atau `install-bridge.bat` untuk membuat pintasan Desktop).

## macOS (Apple Silicon & Intel)
1. Ekstrak `RoboLab-Compiler-Bridge-macOS.zip` ke folder pilihan (misalnya `~/RoboLabBridge`).
2. Klik ganda `start-bridge.command` atau jalankan `bash start-bridge.sh` melalui Terminal.
3. Pastikan Node.js terpasang (`brew install node` atau dari https://nodejs.org).

## Linux
1. Ekstrak `RoboLab-Compiler-Bridge-Linux.tar.gz` atau `.zip`.
2. Jalankan `bash start-bridge.sh` (opsional: `bash install-bridge.sh` untuk membuat launcher aplikasi dan izin grup `dialout`).

## Dashboard Lokal
Saat bridge berjalan, buka `http://127.0.0.1:3001` di browser untuk melihat status koneksi, perangkat USB serial, dan log kompilasi secara langsung.
RoboLab Studio Web akan mendeteksi bridge secara otomatis pada port `3001` hingga `3010`.
