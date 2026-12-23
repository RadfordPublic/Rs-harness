#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off (2026-10-29): antifires + super defences for sam's KBD trips. sam lends test1 a spare anti-dragon shield
# at Edgeville, then goes back to black dragons (picking up blue dragon scales on the way in). test1 picks white
# berries in the Wilderness, brews super defences, then goes back to herbs. Antifires wait for sam's scales (GE).
# Run from rs-sdk/:  nohup bash bots/test1/kbd_brew.sh > bots/test1/kbd_brew.log 2>&1 &
run() { bun --env-file=bots/$1/bot.env "${@:2}" 2>&1 | grep --line-buffered -v '^\['; }
touch bots/sam/STOP bots/test1/herb/STOP
while ps -ef | grep -v grep | grep -qE "bots/sam/(black|dragon)_loop.sh|bots/test1/herb/loop.sh"; do sleep 30; done
rm -f bots/sam/STOP bots/test1/herb/STOP
echo "=== shield handover $(date)"
# The herb loop can leave test1 in the druid dungeon: a bank trip brings it up to Edgeville first.
STEP=bank run test1 bots/test1/herb/druid_herbs.ts > /dev/null
EQUIP="Dragonfire shield" run test1 bots/test1/herb/get_gift.ts &
STEP=give TO=test1 ITEMS="Dragonfire shield:1" run sam bots/sam/spare_shields.ts
wait
nohup bash bots/sam/black_loop.sh >> bots/sam/black_loop.log 2>&1 &
if ! timeout 60 bun sdk/cli.ts test1 2>/dev/null | grep -qi "dragonfire shield"; then
    echo "no shield on test1: skipping berries"; nohup bash bots/test1/herb/loop.sh >> bots/test1/herb/loop.log 2>&1 & exit 1
fi
echo "=== berries $(date)"
STEP=berries MAX_MINUTES=150 run test1 bots/test1/herb/kbd_pots.ts | grep -vE "^(walk|Pathfinding)"
echo "=== brew $(date)"
STEP=brew run test1 bots/test1/herb/kbd_pots.ts | grep -E "banked|grind|DONE|Error"
nohup bash bots/test1/herb/loop.sh >> bots/test1/herb/loop.log 2>&1 &
echo "back to herbs $(date)"
