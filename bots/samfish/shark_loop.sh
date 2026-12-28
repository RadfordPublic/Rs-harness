#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samfish forever: fish+cook TARGET (200) sharks at Catherby, list SELL (all) of them on the GE at 1gp (Varrock west), repeat.
# Consumers buy with bots/shared/ge.ts MODE=buy (or geBuy()); no trade handovers.
# Stop: touch bots/samfish/STOP (then kill the current bun).
cd "$(dirname "$0")/../.."
E=bots/samfish/bot.env
while [ ! -f bots/samfish/STOP ]; do
  rm -f bots/samfish/DONE
  echo "=== $(date) fish"
  STEP=run TARGET=${TARGET:-200} bun --env-file=$E bots/samfish/fish.ts 2>&1 | grep -vE "DEBUG|BotSDK"
  [ -f bots/samfish/DONE ] || { sleep 60; continue; }
  echo "=== $(date) ge sell"
  bun --env-file=$E bots/shared/ge.ts MODE=sell "ITEMS=^shark\$:${SELL:-all}" 2>&1 | grep -vE "DEBUG|BotSDK"
  sleep 20
done
