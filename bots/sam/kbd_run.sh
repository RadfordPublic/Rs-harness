#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One KBD trip for sam, then back to the druid Ranged loop. Run from rs-sdk/.
cd "$(dirname "$0")/../.." || exit 1
L=bots/sam/kbd.log
echo "=== kbd run $(date)" > $L
MINUTES=0 bun --env-file=bots/sam/bot.env bots/samrange/druids.ts >> $L 2>&1   # out of the dungeon, bank at Falador
out=$(FOOD=24 POTS=8 TRIPS=1 bun --env-file=bots/sam/bot.env bots/sam/kbd.ts 2>&1 | tee -a $L | grep -v '^\[')
echo "$out" | grep -E "^(trip|kill|done|stuck|drank|not)|── Error" | tail -25
grep -q "^done:" <<<"$out" || bun --env-file=bots/sam/bot.env bots/shared/flee.ts 2>&1 | grep "^flee"
grep -qE "over: dead|Oh dear" <<<"$out" && { echo "died at KBD: not resuming"; exit 1; }
nohup bash bots/sam/ranged_chain.sh > /dev/null 2>&1 &
echo "back to druids $(date)"
