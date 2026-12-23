#!/usr/bin/env bash
# After a death: rune armour back on, dusty key from Velrak, then the black dragon loop. Run from rs-sdk/.
. bots/shared/busy.sh
run() { bun --env-file=bots/sam/bot.env "$@" 2>&1 | grep --line-buffered -v '^\['; }
run bots/shared/wear_rune.ts | tail -3
STEP=key run bots/sam/black_dragons.ts | grep -E "dusty key|banked|done|Error|already" 
echo "=== regear done $(date) ==="
exec bash bots/sam/black_loop.sh
