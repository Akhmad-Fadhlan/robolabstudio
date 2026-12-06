#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

chmod +x start-bridge.sh 2>/dev/null || true
chmod +x start-bridge.command 2>/dev/null || true
if [ -f "./bin/arduino-cli" ]; then
    chmod +x "./bin/arduino-cli" 2>/dev/null || true
fi

if [ "$(uname -s)" = "Linux" ]; then
    CURRENT_USER="$(whoami)"
    if getent group dialout >/dev/null 2>&1; then
        sudo usermod -a -G dialout "$CURRENT_USER" 2>/dev/null || true
    elif getent group uucp >/dev/null 2>&1; then
        sudo usermod -a -G uucp "$CURRENT_USER" 2>/dev/null || true
    fi

    APPS_DIR="$HOME/.local/share/applications"
    mkdir -p "$APPS_DIR" 2>/dev/null || true
    cat <<EOF > "$APPS_DIR/robolab-bridge.desktop"
[Desktop Entry]
Type=Application
Name=RoboLab Compiler Bridge
Comment=Layanan kompilasi lokal untuk RoboLab Studio Web
Exec=bash -c "cd '$DIR' && ./start-bridge.sh; exec bash"
Terminal=true
Icon=utilities-terminal
Categories=Development;Engineering;
EOF
    chmod +x "$APPS_DIR/robolab-bridge.desktop" 2>/dev/null || true
    echo "Launcher aplikasi dibuat di $APPS_DIR/robolab-bridge.desktop"
elif [ "$(uname -s)" = "Darwin" ]; then
    DESKTOP="$HOME/Desktop"
    if [ -d "$DESKTOP" ]; then
        ln -sf "$DIR/start-bridge.command" "$DESKTOP/RoboLab Compiler Bridge.command"
        echo "Pintasan dibuat di $DESKTOP/RoboLab Compiler Bridge.command"
    fi
fi

echo "Instalasi selesai. Menjalankan RoboLab Compiler Bridge..."
exec bash "$DIR/start-bridge.sh"
