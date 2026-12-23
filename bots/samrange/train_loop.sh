#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samrange: hour-long ranged training rounds (bots/samrange/train.ts). Run from rs-sdk/:
#   nohup bash bots/samrange/train_loop.sh >> bots/samrange/train_loop.log 2>&1 &
# Stop with: touch bots/samrange/STOP.
for ((r = 1; r <= ${ROUNDS:-200}; r++)); do
    [[ -e bots/samrange/STOP ]] && { echo "STOP file"; rm -f bots/samrange/STOP; exit 0; }
    echo "=== round $r $(date) ==="
    out=$(MINUTES=60 bun --env-file=bots/samrange/bot.env bots/samrange/train.ts 2>&1 | grep --line-buffered -v '^\[')
    echo "$out" > bots/samrange/last_round.log
    echo "$out" | grep -E "kills|bow:|arrows:|done:|died|Error"
    grep -q "^died" <<<"$out" && { echo "samrange died"; exit 1; }
    grep -q "out of arrows and coins" <<<"$out" && { echo "out of arrows and coins"; exit 1; }
    sleep 5
done
