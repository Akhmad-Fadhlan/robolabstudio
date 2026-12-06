#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

# Include common Homebrew, nvm, volta, fnm, and local bin paths for non-interactive shells (e.g., macOS .command)
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$HOME/.asdf/shims:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NVM="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -n 1)"
    if [ -n "$LATEST_NVM" ] && [ -d "$HOME/.nvm/versions/node/$LATEST_NVM/bin" ]; then
        export PATH="$HOME/.nvm/versions/node/$LATEST_NVM/bin:$PATH"
    fi
fi

OPEN_UI="1"
if [ "${1:-}" = "--no-open" ]; then
    OPEN_UI="0"
fi

# 1. Verify Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "Node.js belum terpasang di sistem ini."
    if [ "$(uname -s)" = "Darwin" ]; then
        echo "  macOS : brew install node  (atau unduh dari https://nodejs.org)"
    else
        echo "  Ubuntu/Debian : sudo apt update && sudo apt install -y nodejs npm"
        echo "  Fedora        : sudo dnf install -y nodejs"
        echo "  Arch Linux    : sudo pacman -S nodejs"
    fi
    echo ""
    if [ -t 0 ]; then
        read -r -p "Tekan Enter untuk keluar..."
    fi
    exit 1
fi

# 2. Ensure Arduino CLI is available
if [ -f "./bin/arduino-cli" ]; then
    chmod +x "./bin/arduino-cli" 2>/dev/null || true
elif ! command -v arduino-cli >/dev/null 2>&1; then
    echo "Mengunduh Arduino CLI..."
    mkdir -p ./bin
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR=./bin sh || true
    elif command -v wget >/dev/null 2>&1; then
        wget -qO- https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR=./bin sh || true
    fi
    if [ -f "./bin/arduino-cli" ]; then
        chmod +x "./bin/arduino-cli" 2>/dev/null || true
    else
        echo "Catatan: Arduino CLI belum terpasang otomatis. Pasang manual dengan 'brew install arduino-cli' atau dari https://arduino.github.io/arduino-cli/."
    fi
fi

# 3. Advisory for Linux serial port group
if [ "$(uname -s)" = "Linux" ]; then
    CURRENT_USER="$(whoami)"
    if ! groups "$CURRENT_USER" 2>/dev/null | grep -Eq '\b(dialout|uucp)\b'; then
        echo "Catatan Linux: jika port USB tidak terdeteksi, tambahkan izin serial sekali saja:"
        echo "  sudo usermod -a -G dialout $CURRENT_USER"
        echo "lalu log out dan masuk kembali."
        echo ""
    fi
fi

export ROBOLAB_COMPILE_PORT="${ROBOLAB_COMPILE_PORT:-3001}"
export ROBOLAB_OPEN_DASHBOARD="$OPEN_UI"

exec node "$DIR/compile-server.cjs"
