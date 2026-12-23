#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# sam: one Slayer task after another (bots/sam/slayer.ts) until LEVEL (85). Run from rs-sdk/:
#   nohup bash bots/sam/slayer_loop.sh >> bots/sam/slayer_loop.log 2>&1 &
# Stops on a death or anything stuck, so a human can look, or after the task with: touch bots/sam/STOP_SLAYER
for ((r = 1; ; r++)); do
    [[ -e bots/sam/STOP_SLAYER ]] && { echo "STOP_SLAYER"; rm -f bots/sam/STOP_SLAYER; exit 0; }
    echo "=== slayer round $r $(date)"
    # bun can exit 255 after a clean finish, so judge the round by its "done:" line. Tee'd, so the last round can be watched.
    out=$(bun --env-file=bots/sam/bot.env bots/sam/slayer.ts 2>&1 | tee bots/sam/slayer.log | grep -v '^\[')
    echo "$out" | grep -E "^(trip|banked|loot|Vannaka|Turael|no place|done|not )|Error" | tail -40
    grep -q "^done:.*reached" <<<"$out" && exit 0
    grep -q "^done:" <<<"$out" || { echo "slayer stopped"; bun --env-file=bots/sam/bot.env bots/shared/flee.ts 2>&1 | grep "^flee"; exit 1; }
done
