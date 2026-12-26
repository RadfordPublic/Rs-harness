#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samwood to 99 Ranged, Defence and Prayer: cows to Ranged 40, then samrange's chaos druids on longrange (Ranged + Defence),
# burying up to BONES dragon bones from the GE each round. Run from rs-sdk/. Stop with: touch bots/samwood/STOP
E=bots/samwood/bot.env
lvl() { timeout 60 bun sdk/cli.ts samwood 2>/dev/null | grep -oP "^$1: \K[0-9]+" || echo 0; }
fails=0
while [ ! -e bots/samwood/STOP ] && [ $fails -lt 4 ]; do
    r=$(lvl Ranged) d=$(lvl Defence) p=$(lvl Prayer) t0=$SECONDS
    echo "=== $(date) Ranged $r Defence $d Prayer $p"
    [ $r -ge 99 ] && [ $d -ge 99 ] && [ $p -ge 99 ] && { echo "all 99"; exit 0; }
    if [ $r -lt 40 ]; then
        MINUTES=60 UNTIL=40 bun --env-file=$E bots/samrange/train.ts 2>&1 | grep -E "kills|bow:|arrows:|^done:|died|walk|Error"
    else
        BONES=${BONES:-2200} bun --env-file=$E bots/samrange/supply.ts 2>&1 | grep -E "^(bought|done)|Error"
        MINUTES=120 STYLE=long bun --env-file=$E bots/samrange/druids.ts 2>&1 | grep -E "^(trip over|resting|good arrows|arrows:|out of|not going|done)|kills,|Error"
    fi
    if [ $((SECONDS - t0)) -lt 180 ]; then fails=$((fails + 1)); sleep 60; else fails=0; fi
done
echo "stopped: STOP file or 4 quick failures"
