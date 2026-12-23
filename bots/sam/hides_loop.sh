#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Crafting + Magic toward 99 from banked green hides: tan/craft at Al Kharid, then high alch. Run from rs-sdk/:
#   nohup bash bots/sam/hides_loop.sh >> bots/sam/hides_loop.log 2>&1 &   (stop: touch bots/sam/STOP)
set -o pipefail
echo $$ > bots/sam/hides_loop.pid
run() { bun --env-file=bots/sam/bot.env "$@" 2>&1 | grep --line-buffered -v '^\['; }
for ((r = 1; r <= ${ROUNDS:-70}; r++)); do
    [[ -e bots/sam/STOP ]] && { echo "STOP file"; rm -f bots/sam/STOP; exit 0; }
    echo "=== hides round $r $(date) ==="
    out=$(STEP=dhide run bots/sam/magic.ts) || { echo "dhide failed"; echo "$out" | tail -5; exit 1; }
    grep -E "^(hides|thread|leather):" <<<"$out"
    alch=$(STEP=alch run bots/sam/magic.ts) || { echo "alch failed"; echo "$alch" | tail -5; exit 1; }
    tail -1 <<<"$alch"
    grep -q "^hides: 0" <<<"$out" && grep -q "no bodies" <<<"$alch" && { echo "out of hides"; exit 0; }
done
