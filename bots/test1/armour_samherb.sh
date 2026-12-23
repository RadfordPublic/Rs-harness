#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samherb fights green dragons with no armour: test1 pauses its herb loop after the current run, mines
# runite + coal, smiths a rune full helm + rune chainbody, leaves them at Edgeville bank for samherb
# (bots/samherb/GIFT_READY; samherb wears them on its next bank visit), then goes back to herbs. Run from rs-sdk/.
touch bots/test1/herb/STOP
while ps -ef | grep -v grep | grep -q "bots/test1/herb/loop.sh"; do sleep 30; done
rm -f bots/test1/herb/STOP
TO=samherb PRODUCTS="Rune full helm,Rune chainbody" bun --env-file=bots/test1/bot.env bots/test1/rune.ts 2>&1 | grep -v '^\['
nohup bash bots/test1/herb/loop.sh >> bots/test1/herb/loop.log 2>&1 &
echo "back to herbs"
