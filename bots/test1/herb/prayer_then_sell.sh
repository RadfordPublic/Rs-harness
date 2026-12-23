#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Brews prayer potions from test1's banked ranarr (brew.ts), then lists them on the GE at 1gp for sam.
cd "$(dirname "$0")/../../.."
MAX_MINUTES=90 bun --env-file=bots/test1/bot.env bots/test1/herb/brew.ts 2>&1 | grep -vE '^\[|^Pathfinding' > bots/test1/herb/brew.log
grep -E "^done|DONE|Error" bots/test1/herb/brew.log | tail -2
bun --env-file=bots/test1/bot.env bots/shared/ge.ts MODE=sell "ITEMS=^prayer potion\(3\)\$:all" 2>&1 | grep -vE '^\[|^Pathfinding' | grep -iE "prayer|sell|Error"
