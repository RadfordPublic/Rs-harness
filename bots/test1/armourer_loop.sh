#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Auto-resume wrapper for armourer.ts STEP=iron (Smithing to LEVEL). Stop: touch bots/test1/STOP_LOOP (and bots/test1/STOP).
cd "$(dirname "$0")/../.."
while [ ! -f bots/test1/STOP_LOOP ]; do
  STEP=iron LEVEL=${LEVEL:-85} bun --env-file=bots/test1/bot.env bots/test1/armourer.ts 2>&1 | grep -v "^\[BotSDK\]\|^\[Runner\]" 
  echo "=== restart $(date) ==="; sleep 20
done
