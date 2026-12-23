#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samherb unattended pipeline, resumable (markers in bots/samherb/.done_*):
#   1. cows until Att/Str/Def 30   2. Druidic Ritual   3. chaos druid herb loop forever (retries).
# Run from rs-sdk/:  nohup bash bots/samherb/loop.sh >> bots/samherb/loop.log 2>&1 &
# BREW_NOW=1 brews after the first druid run.
# Stop:              touch bots/samherb/STOP   (then kill the current bun if needed)
cd "$(dirname "$0")/../.." || exit 1
B=bots/samherb
run() { bun --env-file=$B/bot.env "$@"; }
stopped() { [ -f $B/STOP ]; }

# The cow script already running (if any) must finish first.
if [ ! -f $B/.done_cows ] && [ -f $B/cow_train.log ]; then
  until grep -qE "TARGET REACHED|stopped|Error|exited" $B/cow_train.log; do sleep 30; done
  grep -q "TARGET REACHED" $B/cow_train.log && touch $B/.done_cows
fi

for i in 1 2 3 4; do
  stopped && exit 0
  [ -f $B/.done_cows ] && break
  echo "=== $(date) cow_train try $i"
  TARGET=30 MAX_MINUTES=60 run $B/cow_train.ts 2>&1 | tee $B/cow_train.log | grep -vE "DEBUG|BotSDK"
  grep -q "TARGET REACHED" $B/cow_train.log && touch $B/.done_cows
  sleep 10
done

for i in 1 2 3; do
  stopped && exit 0
  [ -f $B/.done_ritual ] && break
  echo "=== $(date) druidic_ritual try $i"
  run $B/druidic_ritual.ts 2>&1 | tee $B/ritual.log | grep -vE "DEBUG|BotSDK"
  grep -q "QUEST COMPLETE" $B/ritual.log && touch $B/.done_ritual
  sleep 10
done

n=0
while ! stopped; do
  n=$((n+1))
  echo "=== $(date) druid_herbs run $n"
  MAX_MINUTES=45 run $B/druid_herbs.ts 2>&1 | grep -vE "DEBUG|BotSDK"
  sleep 20
  # Every 3rd run: out of the dungeon, then brew prayer potions (ranarr + snape grass) at Falador.
  if [ $((n % 3)) -eq 0 ] || [ -n "$BREW_NOW" ]; then
    BREW_NOW=
    echo "=== $(date) brew"
    STEP=bank run $B/druid_herbs.ts 2>&1 | grep -vE "DEBUG|BotSDK" | tail -3
    MAX_MINUTES=40 run $B/brew.ts 2>&1 | grep -vE "DEBUG|BotSDK"
    sleep 20
  fi
done
