#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off: after samherb's current druid run, bank, give sam the prayer potions, resume the loop.
cd "$(dirname "$0")/../.."
while ps -ef | grep -v grep | grep -q "samherb/loop.sh"; do sleep 20; done
rm -f bots/samherb/STOP
STEP=bank bun --env-file=bots/samherb/bot.env bots/samherb/druid_herbs.ts > /dev/null 2>&1
ITEMS="Prayer potion(3)" bun --env-file=bots/samherb/bot.env bots/samherb/give.ts > bots/samherb/give.log 2>&1
nohup bash bots/samherb/loop.sh >> bots/samherb/loop.log 2>&1 &
