#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
B=${BOT:-sam}  # BOT=samherb runs it for samherb; LEVEL and GOAL are passed on to slayer.ts
# One Slayer task after another (bots/sam/slayer.ts) until 99. Run from rs-sdk/:
#   nohup bash bots/sam/slayer_loop.sh >> bots/sam/slayer_loop.log 2>&1 &
# Stops on a death or anything stuck, so a human can look, or after the task with: touch bots/sam/STOP_SLAYER
for ((r = 1; ; r++)); do
    [[ -e bots/$B/STOP_SLAYER ]] && { echo "STOP_SLAYER"; rm -f bots/$B/STOP_SLAYER; exit 0; }
    echo "=== slayer round $r $(date)"
    # bun can exit 255 after a clean finish, so judge the round by its "done:" line. Tee'd, so the last round can be watched.
    out=$(bun --env-file=bots/$B/bot.env bots/sam/slayer.ts 2>&1 | tee bots/$B/slayer.log | grep -v '^\[')
    echo "$out" | grep -E "^(trip|banked|loot|Vannaka|Turael|no place|done|not )|Error" | tail -40
    grep -q "^done:.*reached" <<<"$out" && exit 0
    grep -q "^done:" <<<"$out" || { echo "slayer stopped"; bun --env-file=bots/$B/bot.env bots/shared/flee.ts 2>&1 | grep "^flee"; exit 1; }
done
