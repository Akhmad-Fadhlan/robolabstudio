#!/usr/bin/env bash
set -e

if [ "$(uname -s)" = "Darwin" ]; then
    DATA_DIR="${ROBOLAB_DATA_DIR:-$HOME/Library/Application Support/RoboLabCompilerBridge}"
else
    DATA_DIR="${ROBOLAB_DATA_DIR:-$HOME/.local/share/robolab-compiler-bridge}"
fi

STOPPED=0
if [ -f "$DATA_DIR/bridge.pid" ]; then
    PID="$(cat "$DATA_DIR/bridge.pid" 2>/dev/null || true)"
    if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
        kill "$PID" 2>/dev/null || true
        STOPPED=1
    fi
    rm -f "$DATA_DIR/bridge.pid" 2>/dev/null || true
fi

if pkill -f "compile-server.cjs" 2>/dev/null; then
    STOPPED=1
fi

if [ "$STOPPED" = "1" ]; then
    echo "RoboLab Compiler Bridge dihentikan."
else
    echo "RoboLab Compiler Bridge tidak sedang berjalan."
fi
