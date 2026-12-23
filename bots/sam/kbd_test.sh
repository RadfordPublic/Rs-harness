#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One test KBD trip: stops black_loop at the end of its round, runs kbd.ts once, then resumes black dragons.
# Run from rs-sdk/: nohup bash bots/sam/kbd_test.sh > bots/sam/kbd_test.log 2>&1 &
touch bots/sam/STOP
while ps -ef | grep -v grep | grep -q "bots/sam/black_loop.sh"; do sleep 30; done
rm -f bots/sam/STOP
echo "=== kbd test $(date)"
out=$(FOOD=24 POTS=8 TRIPS=1 bun --env-file=bots/sam/bot.env bots/sam/kbd.ts 2>&1 | tee bots/sam/kbd.log | grep -v '^\[')
echo "$out" | grep -E "^(trip|kill|done|stuck|drink|poison)|── Error" | tail -20
grep -q "^done:" <<<"$out" || bun --env-file=bots/sam/bot.env bots/shared/flee.ts 2>&1 | grep "^flee"
grep -qE "over: dead|Oh dear" <<<"$out" && { echo "died at KBD: not resuming"; exit 1; }
nohup bash bots/sam/black_loop.sh >> bots/sam/black_loop.log 2>&1 &
echo "back to black dragons $(date)"
