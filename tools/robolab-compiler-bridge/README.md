# RoboLab Compiler Bridge

Layanan kompilasi dan unggah firmware lokal untuk [RoboLab Studio Web](https://robolabstudios.vercel.app).
Mendukung Arduino Uno, Nano, Mega, ESP32, dan ESP8266 di Windows, macOS, serta Linux.

## Windows (10 / 11)
- **Installer (.exe):** Jalankan `RoboLab-Compiler-Bridge-Setup.exe` dan ikuti panduan instalasi.
- **Paket Portabel (.zip):** Ekstrak ZIP lalu jalankan `start-bridge.bat` (atau `install-bridge.bat` untuk membuat pintasan Desktop).

## macOS (Apple Silicon M1–M4 & Intel)
- **Paket Aplikasi (.zip):** Ekstrak `RoboLab-Compiler-Bridge-macOS.zip`:
  - Pindahkan **`RoboLab Compiler Bridge.app`** ke folder **Applications** lalu buka (pada macOS pertama kali, klik kanan → **Open** atau buka **System Settings → Privacy & Security → Open Anyway**), **ATAU**
  - Klik ganda **`Install RoboLab Bridge.command`** untuk memasang aplikasi otomatis ke Applications dan menghapus pembatasan quarantine.
- **Terminal 1 Baris (Direkomendasikan di macOS):** Tempel perintah dari modal Download di RoboLab Studio Web agar aplikasi langsung terpasang di Applications tanpa peringatan Gatekeeper.

## Linux (Ubuntu, Debian, Fedora, Arch, Raspberry Pi)
- **Ubuntu / Debian / Mint / Raspberry Pi OS (`.deb`):**
  ```bash
  sudo apt install ./RoboLab-Compiler-Bridge-Linux.deb
  robolab-bridge
  ```
  Aplikasi juga muncul langsung di menu aplikasi desktop (**RoboLab Compiler Bridge**).
- **Semua Distro (`.tar.gz` / `.zip`):**
  Ekstrak arsip lalu jalankan `./install.sh` (memasang ke `~/.local/share/robolab-compiler-bridge`, membuat shortcut menu aplikasi, dan menyiapkan izin USB `dialout`) atau `./start-bridge.sh` untuk mode portabel.

## Dashboard Lokal
Saat bridge berjalan, buka `http://127.0.0.1:3001` di browser untuk melihat status koneksi, perangkat USB serial, dan log kompilasi secara langsung.
RoboLab Studio Web akan mendeteksi bridge secara otomatis pada port `3001` hingga `3010`.
