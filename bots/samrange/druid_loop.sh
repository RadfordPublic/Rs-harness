#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samrange: Taverley chaos druids for herbs, 2-hour rounds. Stop with: touch bots/samrange/STOP. Run from rs-sdk/.
cd "$(dirname "$0")/../.." || exit 1
echo $$ > bots/samrange/druid_loop.pid
for ((r = 1; ; r++)); do
    [[ -e bots/samrange/STOP ]] && { echo "STOP file"; rm -f bots/samrange/STOP; exit 0; }
    echo "=== round $r $(date) ==="
    # GE run first: sharks for food, samherb's dragon bones buried for Prayer (ranged tank build).
    bun --env-file=bots/samrange/bot.env bots/samrange/supply.ts 2>&1 | grep -E "^(bought|done|buy|sell)|Error" | tail -4
    out=$(bun --env-file=bots/samrange/bot.env bots/samrange/druids.ts 2>&1)
    grep -vE '^\[|^Pathfinding|^walk|^climb' <<<"$out" | grep -E "^(trip over|resting|done|out of|not going)|Error" | tail -12
    grep -q "^done:" <<<"$out" || { echo "round failed"; echo "$out" | tail -8; exit 1; }
    grep -qE "out of arrows|not going" <<<"$out" && { echo "needs arrows"; exit 1; }
done
