#!/usr/bin/env bash
cd "$(dirname "$0")"
chmod +x ./start-bridge.sh 2>/dev/null || true
exec bash ./start-bridge.sh
