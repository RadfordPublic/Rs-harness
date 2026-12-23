#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samherb: green dragon trips from Edgeville, fed by samfish's 1gp shark listings on the GE. Run from rs-sdk/:
#   nohup bash bots/samherb/dragon_loop.sh >> bots/samherb/dragon_loop.log 2>&1 &
# Stop with: touch bots/samherb/STOP. Hides stay banked (sam or samherb crafts them later).
# When the bank runs low on food it buys sharks at the GE (bots/shared/ge.ts), retrying every 30 minutes
# until some are on sale. GIFT_READY trades from other bots still work at the bank.
set -o pipefail
run() { bun --env-file=bots/samherb/bot.env "$@" 2>&1 | grep --line-buffered -v '^\['; }
for ((r = 1; r <= ${ROUNDS:-500}; r++)); do
    [[ -e bots/samherb/STOP ]] && { echo "STOP file"; exit 0; }
    echo "=== round $r $(date) ==="
    # Raw output (with the [Runner] error lines run() filters) goes to last_round.log.
    out=$(TRIPS=1 bun --env-file=bots/samherb/bot.env bots/samherb/green_dragons.ts 2>&1 | tee bots/samherb/last_round.log | grep -v '^\[')
    # bun can exit 255 after a clean finish, so judge the round by its "done:" line.
    grep -q "^done:" <<<"$out" || { echo "dragons failed"; echo "$out" | tail -5; run bots/shared/flee.ts | grep "^flee"; exit 1; }
    echo "$out" | grep -E "^(trip|banked|done|sharks)"
    grep -qE "over: dead|not going|stuck" <<<"$out" && { echo "dragons stopped"; run bots/shared/flee.ts | grep "^flee"; exit 1; }
    # Every 5th round: list the banked dragon bones on the GE at 1gp (samrange buys and buries them).
    if (( r % 5 == 0 )); then echo "listing dragon bones"; run bots/shared/ge.ts MODE=sell "ITEMS=^dragon bones\$:all" | grep -E "^sell"; fi
    food=$(grep -o "lobsters in bank [0-9]*" <<<"$out" | tail -1 | grep -o "[0-9]*$")
    if [[ -n $food && $food -lt 18 ]] || grep -q "not enough" <<<"$out"; then
        echo "bank food ${food:-?}: buying sharks on the GE"
        # (A tee to /dev/stderr here once truncated this log and never saw the buy, so it bought 200 every 30 min.)
        for ((try = 0; ; try++)); do
            ge=$(run bots/shared/ge.ts MODE=buy "ITEMS=^shark\$:200"); grep "^buy" <<<"$ge"
            grep -qE "buy Shark: [1-9]" <<<"$ge" && break
            [[ -e bots/samherb/STOP ]] && { echo "STOP file"; exit 0; }
            echo "no sharks on sale, retry in 30 min"; sleep 1800
        done
    fi
done
