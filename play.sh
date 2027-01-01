#!/usr/bin/env bash
# Launches Claude Code inside rs-sdk/ (where its CLAUDE.md and the rs-agent
# MCP server live), then saves your bots back into this repo on exit.
#   ./play.sh                       interactive session
#   ./play.sh "train woodcutting on mybot"   start with a prompt
#   ./play.sh --local ["prompt"]    use OpenCode and a model on your PC (LOCAL-MODELS.md)
cd "$(dirname "$0")"
if [ "${1:-}" = --local ]; then
  shift
  command -v opencode >/dev/null 2>&1 || { echo "OpenCode not found. See LOCAL-MODELS.md, step 2" >&2; exit 1; }
  # RS_GUIDE fills opencode.json's instructions, which only Windows needs: here AGENTS.md is a working symlink.
  launch=(env RS_GUIDE=none opencode --standalone)
  [ $# -gt 0 ] && launch+=(--prompt "$*")
else
  launch=(claude "$@")
fi
bun tools/bots-sync.ts restore >/dev/null
(cd rs-sdk && "${launch[@]}")
bun tools/bots-sync.ts save
