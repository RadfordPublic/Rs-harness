#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samfish to 99 Attack, Strength, Defence and Prayer: cows to 40, then test1's chaos druids, burying up to BONES dragon bones
# from the GE each round. Run from rs-sdk/. Stop with: touch bots/samfish/STOP
E=bots/samfish/bot.env
lvl() { timeout 60 bun sdk/cli.ts samfish 2>/dev/null | grep -oP "^$1: \K[0-9]+" || echo 0; }
fails=0
while [ ! -e bots/samfish/STOP ] && [ $fails -lt 4 ]; do
    a=$(lvl Attack) s=$(lvl Strength) d=$(lvl Defence) p=$(lvl Prayer) t0=$SECONDS
    echo "=== $(date) Attack $a Strength $s Defence $d Prayer $p"
    low=$(printf '%s\n' $a $s $d | sort -n | head -1)
    [ $low -ge 99 ] && [ $p -ge 99 ] && { echo "all 99"; exit 0; }
    if [ $low -lt 40 ]; then
        TARGET=40 MAX_MINUTES=60 bun --env-file=$E bots/samherb/cow_train.ts 2>&1 | grep -E "^(kills|start|TARGET|stopped|HP low)|Error"
    else
        BONES=${BONES:-2200} bun --env-file=$E bots/samrange/supply.ts 2>&1 | grep -E "^(bought|done)|Error"
        MAX_MINUTES=120 bun --env-file=$E bots/test1/herb/druid_herbs.ts 2>&1 | grep -E "^(kills|bank trip|low HP|no food|DIED|done)|Error"
    fi
    if [ $((SECONDS - t0)) -lt 180 ]; then fails=$((fails + 1)); sleep 60; else fails=0; fi
done
echo "stopped: STOP file or 4 quick failures"
