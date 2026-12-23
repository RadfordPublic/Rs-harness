#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off (2026-10-28): sam buys an adamant platebody (no Dragon Slayer) + rune platelegs for samherb and a rune longsword for test1,
# then trades them over at Edgeville bank along with its spare rune kiteshield. Every loop is paused
# between trips and restarted afterwards. Run from rs-sdk/:
#   nohup bash bots/sam/gear_fleet.sh > bots/sam/gear_fleet.log 2>&1 &
# (No pgrep in Git Bash: use ps -ef | grep.)
cd "$(dirname "$0")/../.." || exit 1
running() { ps -ef | grep -v grep | grep -qE "$1"; }
waitfor() { while running "$1"; do sleep 30; done; }
run() { bun --env-file=bots/$1/bot.env "${@:2}" 2>&1 | grep --line-buffered -vE '^\[|^> '; }
say() { echo "=== $(date +%H:%M) $*"; }

say "pause sam after its current trip"
for p in $(ps -ef | grep -v grep | grep "bash bots/sam/dragon_loop.sh" | awk '{print $2}'); do kill $p; done
waitfor "bots/sam/(green_dragons|magic)\.ts"

say "sam buys"
STEP=scavvo GIFT=1 LONGSWORD=1 ADDY_BODY=1 run sam bots/sam/buy_gear.ts

say "pause samherb"
touch bots/samherb/STOP
waitfor "bots/samherb/(dragon_loop\.sh|green_dragons\.ts)"
say "give samherb"
EQUIP="Adamant platebody,Rune platelegs,Adamant full helm" run samherb bots/samherb/get_gift.ts &
STEP=give TO=samherb ITEMS="Adamant platebody:1,Rune platelegs:1,Adamant full helm:1" run sam bots/sam/spare_shields.ts
wait
rm -f bots/samherb/STOP
nohup bash bots/samherb/dragon_loop.sh >> bots/samherb/dragon_loop.log 2>&1 &

say "pause test1 after its current druid run"
touch bots/test1/herb/STOP
waitfor "bots/test1/herb/(loop\.sh|druid_herbs\.ts|brew\.ts)"
say "give test1"
EQUIP="Rune longsword,Rune kiteshield" run test1 bots/test1/herb/get_gift.ts &
STEP=give TO=test1 ITEMS="Rune longsword:1,Rune kiteshield:1" run sam bots/sam/spare_shields.ts
wait
rm -f bots/test1/herb/STOP
nohup bash bots/test1/herb/loop.sh >> bots/test1/herb/loop.log 2>&1 &

say "restart sam"
ROUNDS=100 nohup bash bots/sam/dragon_loop.sh > /dev/null 2>&1 &
for b in samherb test1; do say "$b gear"; timeout 60 bun sdk/cli.ts $b 2>/dev/null | sed -n '/## Equipment/,/## Combat/p'; done
say done
