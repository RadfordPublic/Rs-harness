#!/usr/bin/env bash
# Your bots' highlight reel: what they really achieved since you last looked, each told by its own channel.
# Reads the server saves only, so it is safe while bots are playing, and works with the server off.
#   ./highlights.sh
set -euo pipefail
cd "$(dirname "$0")"
bun tools/highlights/index.ts
page=highlights/reel.html
if command -v xdg-open >/dev/null; then xdg-open "$page"
elif command -v open >/dev/null; then open "$page"
else start "" "$page"; fi
