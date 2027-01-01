#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Barrows runs until a bot has opened that many chests, restocking every three. Run again to take it up where it was.
#   bash bots/shared/barrows.sh <bot> <chests>      from rs-sdk/. Stop with: touch bots/<bot>/STOP (ends after the current runs)
B=$1 N=$2 E=bots/$1/bot.env L=bots/$1/barrows.log A=bots/$1/barrows_all.log
touch $A; fails=0
count() { grep -c "CHEST:" $A; }
while [ ! -e bots/$B/STOP ] && [ $(count) -lt $N ]; do
    left=$((N - $(count))); [ $left -gt 3 ] && left=3
    s=$(bun --env-file=$E bots/shared/barrows_stock.ts 2>&1 </dev/null | grep -E "^(READY|SHORT)|Error ──")
    echo "$(date +%H:%M) $(count)/$N chests | $s"
    case $s in READY*) ;; SHORT*) sleep 300; continue ;; *) fails=$((fails + 1)); [ $fails -ge 3 ] && break; sleep 30; continue ;; esac
    RUNS=$left bun --env-file=$E bots/sam/barrows.ts > $L 2>&1 </dev/null; grep -E "CHEST:|rror ──|DIED" $L | tee -a $A
    grep -q "DIED" $L && { echo "$B died"; exit 1; }   # his gear is on the ground there: somebody has to look
    grep -q "rror ──" $L && cp $L bots/$B/barrows_error.log
    if grep -q "CHEST:" $L; then fails=0; else fails=$((fails + 1)); [ $fails -ge 3 ] && break; fi
done
echo "$(date +%H:%M) over: $(count)/$N chests"; [ $(count) -ge $N ]
