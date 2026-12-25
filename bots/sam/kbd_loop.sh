#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Waits for ranged_chain.sh (Ranged 99) to finish, then loops single KBD trips, buying food before each. Run from rs-sdk/.
# Stops at GOAL kills (100), on a death, on low food in the bank, or with: touch bots/sam/STOP_KBD
cd "$(dirname "$0")/../.." || exit 1
while ps -ef | grep -v grep | grep -q "bots/sam/ranged_chain.sh"; do sleep 60; done
echo "=== ranged done $(date)"
for ((r = 1; ; r++)); do
    [[ -e bots/sam/STOP_KBD ]] && { echo "STOP_KBD"; rm -f bots/sam/STOP_KBD; exit 0; }
    echo "=== kbd round $r $(date)"
    # Food: samfish lists its sharks on the GE at 1gp; top up before every trip.
    bun --env-file=bots/sam/bot.env bots/shared/ge.ts MODE=buy "ITEMS=^shark\$:40,^antipoison\(\d\)\$:2,^prayer potion\(\d\)\$:4" 2>&1 | grep -E "^(buy|bought)|Error" | tail -3
    out=$(FOOD=24 POTS=4 SUPER_ATT=1 TRIPS=1 bun --env-file=bots/sam/bot.env bots/sam/kbd.ts 2>&1 | tee bots/sam/kbd.log | grep -v '^\[')
    echo "$out" | grep -E "^(trip|done|stuck|not)|── Error" | tail -8
    kills=$(sed -nE 's/^done: ([0-9]+) kills.*/\1/p' <<<"$out" | tail -1)
    [ "${kills:-0}" -ge "${GOAL:-100}" ] && { echo "goal reached: $kills kills"; exit 0; }
    grep -q "^done:" <<<"$out" || bun --env-file=bots/sam/bot.env bots/shared/flee.ts 2>&1 | grep "^flee"
    grep -qE "over: dead|Oh dear" <<<"$out" && { echo "died at KBD: stopping"; exit 1; }
    # Short on sharks: wait for samfish to list more rather than stopping.
    grep -q "not enough food" <<<"$out" && { echo "short on supplies: retrying in 1 min"; sleep 60; continue; }
    grep -qE "not going|stuck" <<<"$out" && { echo "can't go: stopping"; exit 1; }
done
