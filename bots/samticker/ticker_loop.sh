#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samticker: market news from the Grand Exchange, all day. Run from rs-sdk/:
#   nohup bash bots/samticker/ticker_loop.sh >> bots/samticker/ticker_loop.log 2>&1 &
# Stop: touch bots/samticker/STOP (then it ends after the current 4 hours; kill its bun to stop now)
fails=0
while [[ ! -e bots/samticker/STOP ]]; do
    echo "=== $(date)"
    if bun --env-file=bots/samticker/bot.env bots/samticker/ticker.ts 2>&1 | tee bots/samticker/ticker.log | grep --line-buffered -E "^(news|done)|Error" | tee /dev/stderr | grep -q "^done:"; then fails=0
    else fails=$((fails + 1)); [[ $fails -ge 5 ]] && { echo "5 failures in a row, stopping"; exit 1; }; sleep 60; fi
done
rm -f bots/samticker/STOP
