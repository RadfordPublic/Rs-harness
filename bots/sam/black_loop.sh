#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# sam: black dragon trips in Taverley Dungeon (bots/sam/black_dragons.ts). Run from rs-sdk/:
#   nohup bash bots/sam/black_loop.sh >> bots/sam/black_loop.log 2>&1 &
# Stop with: touch bots/sam/STOP. Stops on a death or anything stuck, so a human can look.
set -o pipefail
# touch bots/sam/GREEN to make sam do green dragons instead (rm it to come back).
[[ -e bots/sam/GREEN ]] && ROUNDS=${ROUNDS:-500} exec bash bots/sam/dragon_loop.sh
run() { bun --env-file=bots/sam/bot.env "$@" 2>&1 | grep --line-buffered -v '^\['; }
for ((r = 1; r <= ${ROUNDS:-500}; r++)); do
    [[ -e bots/sam/STOP ]] && { echo "STOP file"; rm -f bots/sam/STOP; exit 0; }
    echo "=== round $r $(date) ==="
    out=$(TRIPS=5 run bots/sam/black_dragons.ts)
    # bun can exit 255 after a clean finish, so judge the round by its "done:" line.
    grep -q "^done:" <<<"$out" || { echo "dragons failed"; echo "$out" | tail -8; run bots/shared/flee.ts | grep "^flee"; exit 1; }
    echo "$out" | grep -E "^(trip|banked|done|ge restock|kill|not enough)"
    # Without prayer potions it's one kill per altar trip: do green dragons until the GE has more.
    pots=$(grep -o "pots in bank [0-9]*" <<<"$out" | tail -1 | grep -o "[0-9]*$")
    if [[ $pots == 0 ]] && grep "^done:" <<<"$out" | grep -q "pots 0$"; then
        echo "out of prayer potions: 6 green dragon rounds"
        ROUNDS=6 bash bots/sam/dragon_loop.sh || exit 1
    fi
    # Short on food (the GE has had no sharks): green dragon rounds, which fish their own lobsters.
    if grep -q "not enough food" <<<"$out"; then
        echo "not enough food: 6 green dragon rounds"
        ROUNDS=6 bash bots/sam/dragon_loop.sh || exit 1
        continue
    fi
    # A failed GE restock once left sam fighting on with no food: stop and let a human look.
    grep -qE "over: dead|not going|stuck|no dusty|ge restock failed" <<<"$out" && { echo "black dragons stopped"; echo "$out" | tail -8; run bots/shared/flee.ts | grep "^flee"; exit 1; }
done
