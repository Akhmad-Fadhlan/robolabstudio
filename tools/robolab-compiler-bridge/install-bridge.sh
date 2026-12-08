#!/usr/bin/env bash
set -e

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="$HOME/.local/share/robolab-compiler-bridge"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons/hicolor/512x512/apps"

echo "=================================================="
echo "  Instalasi RoboLab Compiler Bridge (Linux)"
echo "=================================================="
echo ""

mkdir -p "$INSTALL_DIR" "$INSTALL_DIR/bin" "$INSTALL_DIR/logs" "$BIN_DIR" "$APPS_DIR" "$ICON_DIR"

# 1. Copy runtime files into ~/.local/share/robolab-compiler-bridge
if [ "$SRC_DIR" != "$INSTALL_DIR" ]; then
    echo "[1/4] Menyalin berkas bridge ke $INSTALL_DIR..."
    for f in compile-server.cjs bridge-dashboard.cjs blynk-bridge.cjs arduino-sketch.cjs cloud-compiler.cjs start-bridge.sh stop-bridge.sh robolab-icon.png; do
        if [ -f "$SRC_DIR/$f" ]; then
            cp -f "$SRC_DIR/$f" "$INSTALL_DIR/$f"
        fi
    done
    for d in arduino-data cloud-binaries; do
        if [ -d "$SRC_DIR/$d" ]; then
            rm -rf "$INSTALL_DIR/$d"
            cp -R "$SRC_DIR/$d" "$INSTALL_DIR/$d"
        fi
    done
else
    echo "[1/4] Berkas sudah berada di $INSTALL_DIR."
fi

chmod +x "$INSTALL_DIR/start-bridge.sh" "$INSTALL_DIR/stop-bridge.sh" 2>/dev/null || true

# 2. Install CLI launcher (~/.local/bin/robolab-bridge) & desktop menu icon
echo "[2/4] Membuat perintah 'robolab-bridge' dan pintasan menu aplikasi..."
cat <<'EOF' > "$BIN_DIR/robolab-bridge"
#!/usr/bin/env bash
exec "$HOME/.local/share/robolab-compiler-bridge/start-bridge.sh" "$@"
EOF
chmod +x "$BIN_DIR/robolab-bridge"

ICON_PATH="utilities-terminal"
if [ -f "$INSTALL_DIR/robolab-icon.png" ]; then
    cp -f "$INSTALL_DIR/robolab-icon.png" "$ICON_DIR/robolab-compiler-bridge.png"
    ICON_PATH="$ICON_DIR/robolab-compiler-bridge.png"
fi

cat <<EOF > "$APPS_DIR/robolab-compiler-bridge.desktop"
[Desktop Entry]
Version=1.0
Type=Application
Name=RoboLab Compiler Bridge
Comment=Layanan kompilasi & upload lokal untuk RoboLab Studio Web
Exec=$INSTALL_DIR/start-bridge.sh
Icon=$ICON_PATH
Terminal=true
Categories=Development;Electronics;Engineering;
StartupNotify=true
EOF
chmod +x "$APPS_DIR/robolab-compiler-bridge.desktop" 2>/dev/null || true

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$APPS_DIR" 2>/dev/null || true
fi

# 3. USB serial permissions (dialout / uucp)
echo "[3/4] Memeriksa izin akses port serial USB..."
CURRENT_USER="$(whoami)"
if ! groups "$CURRENT_USER" 2>/dev/null | grep -Eq '\b(dialout|uucp)\b'; then
    if getent group dialout >/dev/null 2>&1; then
        echo "      Menambahkan $CURRENT_USER ke grup 'dialout' (mungkin meminta password sudo)..."
        if [ -t 0 ] && command -v sudo >/dev/null 2>&1; then
            sudo usermod -a -G dialout "$CURRENT_USER" 2>/dev/null || true
        else
            echo "      Jalankan manual sekali: sudo usermod -a -G dialout $CURRENT_USER"
        fi
    elif getent group uucp >/dev/null 2>&1; then
        echo "      Menambahkan $CURRENT_USER ke grup 'uucp'..."
        if [ -t 0 ] && command -v sudo >/dev/null 2>&1; then
            sudo usermod -a -G uucp "$CURRENT_USER" 2>/dev/null || true
        else
            echo "      Jalankan manual sekali: sudo usermod -a -G uucp $CURRENT_USER"
        fi
    fi
else
    echo "      Izin port serial USB sudah aktif."
fi

# 4. Launch bridge
echo "[4/4] Instalasi selesai! Menjalankan RoboLab Compiler Bridge..."
echo "      Menu Aplikasi : RoboLab Compiler Bridge"
echo "      Perintah CLI  : $BIN_DIR/robolab-bridge"
echo ""
exec "$INSTALL_DIR/start-bridge.sh" "$@"
