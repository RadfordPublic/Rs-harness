#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Waits for kbd_pots.ts to finish, then hands the potions to sam.
cd "$(dirname "$0")/../../.."
while pgrep -f "herb/kbd_pots.ts" >/dev/null || ps -ef | grep -v grep | grep -q "herb/kbd_pots.ts"; do sleep 30; done
bun --env-file=bots/test1/bot.env bots/test1/herb/give_pots.ts >> bots/test1/herb/give_pots.log 2>&1
