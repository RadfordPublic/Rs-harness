#!/usr/bin/env bash
# Your bots' page: sam's hunt for the whip, a replay of its real trips, the bots' market, and what everyone achieved since you last looked.
# Reads the server saves only, so it is safe while bots are playing, and works with the server off.
#   ./highlights.sh
set -euo pipefail
cd "$(dirname "$0")"
bun tools/highlights/index.ts
page=highlights/reel.html
if command -v xdg-open >/dev/null; then xdg-open "$page"
elif command -v open >/dev/null; then open "$page"
else start "" "$page"; fi
