#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off: sam fetches 2 spare anti-dragon shields, gives samherb one + rune longsword + sharks,
# then sam's dragon loop resumes. samherb (after its herb loop stops) takes the gift and starts dragons.
cd "$(dirname "$0")/../.."
run() { bun --env-file=bots/$1/bot.env "${@:2}" 2>&1 | grep --line-buffered -v '^\['; }
STEP=shields N=2 run sam bots/sam/spare_shields.ts | tee bots/sam/spare_shields.log
( while pgrep -f "bots/samherb/loop.sh" >/dev/null; do sleep 15; done
  rm -f bots/samherb/STOP
  STEP=bank run samherb bots/samherb/druid_herbs.ts > /dev/null
  run samherb bots/samherb/get_gift.ts | tee bots/samherb/get_gift.log ) &
STEP=give TO=samherb run sam bots/sam/spare_shields.ts | tee -a bots/sam/spare_shields.log
wait
ROUNDS=100 nohup bash bots/sam/dragon_loop.sh >> bots/sam/dragon_loop.log 2>&1 &
