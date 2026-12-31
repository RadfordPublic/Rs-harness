#!/usr/bin/env bash
# Runs your own game server: engine (http://localhost:8888) + gateway
# (ws://localhost:7780). Ctrl+C stops both. New bots point here by default:
#   ./setup.sh mybot
set -euo pipefail
cd "$(dirname "$0")/rs-sdk/server"

# Browser client bundle (the engine serves webclient/out); rebuild when rs-sdk has moved.
rev=$(git rev-parse HEAD)
if [ "$(cat webclient/out/.built-rev 2>/dev/null)" != "$rev" ]; then
    (cd webclient && bun install && bun run build)
    echo "$rev" > webclient/out/.built-rev
fi

# Game content: the engine only packs it when there is none, so rebuild it too when rs-sdk has moved.
# rs-sdk ships modified game content, so the upstream checksum check must be off.
export BUILD_VERIFY=false
if [ "$(cat engine/data/pack/.built-rev 2>/dev/null)" != "$rev" ]; then
    (cd engine && bun install && bun run build)
    echo "$rev" > engine/data/pack/.built-rev
fi

(cd gateway && bun install >/dev/null && bun run gateway) &
GATEWAY=$!
trap 'kill $GATEWAY 2>/dev/null' EXIT

# NODE_TICKRATE (ms per tick, default 400) can be lowered for faster gameplay.
# WORLD_FEED: live positions and chat for the rs-world 3D viewer.
cd engine && WORLD_FEED=true bun run start
