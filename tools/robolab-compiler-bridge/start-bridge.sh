#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

# Include common Homebrew, nvm, volta, fnm, asdf, mise, and local bin paths
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$HOME/.asdf/shims:$HOME/.local/share/mise/shims:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NVM="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -n 1)"
    if [ -n "$LATEST_NVM" ] && [ -d "$HOME/.nvm/versions/node/$LATEST_NVM/bin" ]; then
        export PATH="$HOME/.nvm/versions/node/$LATEST_NVM/bin:$PATH"
    fi
fi

# Writable user-space data dir (works even when installed in read-only /opt or /Applications)
if [ "$(uname -s)" = "Darwin" ]; then
    DATA_DIR="${ROBOLAB_DATA_DIR:-$HOME/Library/Application Support/RoboLabCompilerBridge}"
else
    DATA_DIR="${ROBOLAB_DATA_DIR:-$HOME/.local/share/robolab-compiler-bridge}"
fi
mkdir -p "$DATA_DIR/bin" "$DATA_DIR/logs" 2>/dev/null || true
export ROBOLAB_DATA_DIR="$DATA_DIR"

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

# 2. Ensure Arduino CLI is available (store in writable DATA_DIR/bin)
CLI_BIN=""
if [ -x "$DIR/bin/arduino-cli" ]; then
    CLI_BIN="$DIR/bin/arduino-cli"
elif [ -x "$DATA_DIR/bin/arduino-cli" ]; then
    CLI_BIN="$DATA_DIR/bin/arduino-cli"
elif command -v arduino-cli >/dev/null 2>&1; then
    CLI_BIN="$(command -v arduino-cli)"
fi

if [ -z "$CLI_BIN" ]; then
    echo "Mengunduh Arduino CLI ke $DATA_DIR/bin..."
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$DATA_DIR/bin" sh || true
    elif command -v wget >/dev/null 2>&1; then
        wget -qO- https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$DATA_DIR/bin" sh || true
    fi
    if [ -f "$DATA_DIR/bin/arduino-cli" ]; then
        chmod +x "$DATA_DIR/bin/arduino-cli" 2>/dev/null || true
        CLI_BIN="$DATA_DIR/bin/arduino-cli"
    else
        echo "Catatan: Arduino CLI belum terpasang otomatis. Pasang manual dari https://arduino.github.io/arduino-cli/."
    fi
fi

if [ -n "$CLI_BIN" ]; then
    export ROBOLAB_ARDUINO_CLI="$CLI_BIN"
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

echo "$$" > "$DATA_DIR/bridge.pid" 2>/dev/null || true
exec node "$DIR/compile-server.cjs"
