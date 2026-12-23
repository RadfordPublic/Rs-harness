#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samherb died and lost its Dragonfire shield: sam stops its black dragon loop after the current round,
# fetches a spare from the Duke and trades it over, then both loops restart. Run from rs-sdk/.
touch bots/sam/STOP
while ps -ef | grep -v grep | grep -q "bots/sam/black_loop.sh"; do sleep 30; done
rm -f bots/sam/STOP
STEP=shields N=1 bun --env-file=bots/sam/bot.env bots/sam/spare_shields.ts 2>&1 | grep -v '^\['
EQUIP="Dragonfire shield,Rune longsword" bun --env-file=bots/samherb/bot.env bots/samherb/get_gift.ts > bots/samherb/get_gift.log 2>&1 &
STEP=give TO=samherb ITEMS="Dragonfire shield:1" bun --env-file=bots/sam/bot.env bots/sam/spare_shields.ts 2>&1 | grep -v '^\['
wait
tail -4 bots/samherb/get_gift.log
nohup bash bots/samherb/dragon_loop.sh >> bots/samherb/dragon_loop.log 2>&1 &
nohup bash bots/sam/black_loop.sh >> bots/sam/black_loop.log 2>&1 &
echo restarted
