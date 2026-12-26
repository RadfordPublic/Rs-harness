#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# sam: steel dragon trips (bots/sam/steel_dragons.ts) until the dragon platelegs drop. Run from rs-sdk/:
#   nohup bash bots/sam/steel_dragons_loop.sh >> bots/sam/steel_dragons_loop.log 2>&1 &
# Stops on a death or anything stuck, so a human can look, or after the trip with: touch bots/sam/STOP_STEEL
for ((r = 1; ; r++)); do
    [[ -e bots/sam/STOP_STEEL ]] && { echo "STOP_STEEL"; rm -f bots/sam/STOP_STEEL; exit 0; }
    echo "=== steel trip $r $(date)"
    out=$(bun --env-file=bots/sam/bot.env bots/sam/steel_dragons.ts 2>&1 | tee bots/sam/steel_dragons.log | grep -v '^\[')
    echo "$out" | grep -E "^(trip|banked|loot|done)|Error" | tail -40
    grep -q "^done:.*reached" <<<"$out" && exit 0
    grep -q "^done:" <<<"$out" || { echo "steel stopped"; STEP=home bun --env-file=bots/sam/bot.env bots/sam/steel_dragons.ts 2>&1 | grep -E "Error|^Pos"; exit 1; }
done
