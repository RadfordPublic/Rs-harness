#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Waits for kbd_pots.ts to finish, then lists the King Black Dragon potions on the GE at 1gp
# (replaces give_pots.ts trades; sam buys them with bots/shared/ge.ts / geBuy). Runes are never listed.
cd "$(dirname "$0")/../../.."
while ps -ef | grep -v grep | grep -q "herb/kbd_pots.ts"; do sleep 30; done
bun --env-file=bots/test1/bot.env bots/shared/ge.ts MODE=sell \
  "ITEMS=^(super attack|super strength|antipoison|prayer potion)\(\d\)\$:all" >> bots/test1/herb/ge_sell.log 2>&1
