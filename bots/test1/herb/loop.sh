#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# test1 takes over samherb's herb role (samherb now hunts green dragons with sam).
#   1. Druidic Ritual   2. chaos druid herb loop forever; identifying herbs trains Herblore.
#   3. Every 3rd run, once Herblore >= 38: brew prayer potions at Falador (brew.ts).
# Scripts are copies of bots/samherb/*.ts; progress files live in this folder.
# Run from rs-sdk/:  nohup bash bots/test1/herb/loop.sh >> bots/test1/herb/loop.log 2>&1 &
# Stop:              touch bots/test1/herb/STOP
cd "$(dirname "$0")/../../.." || exit 1
D=bots/test1/herb
run() { bun --env-file=bots/test1/bot.env "$@"; }
stopped() { [ -f $D/STOP ]; }
herblore() { timeout 60 bun sdk/cli.ts test1 2>/dev/null | grep -oP '^Herblore: \K[0-9]+' || echo 0; }

for i in 1 2 3; do
  stopped && exit 0
  [ -f $D/.done_ritual ] && break
  echo "=== $(date) druidic_ritual try $i"
  run bots/shared/druidic_ritual.ts 2>&1 | tee $D/ritual.log | grep -vE "DEBUG|BotSDK"
  grep -q "QUEST COMPLETE" $D/ritual.log && touch $D/.done_ritual
  sleep 10
done
[ -f $D/.done_ritual ] || { echo "ritual not done; stopping"; exit 1; }

# Back-off: a herb run that ends in under 3 minutes is a failure (crash, bad state). Each one in a
# row doubles the pause (1, 2, 4 ... 32 min, cap 60) so a repeating error can't spin thousands of runs
# (Oct 31 - Nov 18 2026: an empty herb_progress.json crashed ~23,700 runs back to back).
n=0; fails=0
backoff() { local s=$((60 << (fails < 6 ? fails : 6))); [ $s -gt 3600 ] && s=3600
  echo "=== $(date) $1 failed ($fails in a row); sleeping ${s}s"; sleep $s; }
while ! stopped; do
  echo "=== $(date) druid_herbs run $((n+1))"
  t0=$(date +%s)
  MAX_MINUTES=45 run $D/druid_herbs.ts 2>&1 | grep -vE "DEBUG|BotSDK"
  if [ $(( $(date +%s) - t0 )) -lt 180 ]; then
    # Usually stranded past the members gate (3132, 9917) in the dungeon: walk out before backing off.
    timeout 400 bun --env-file=bots/test1/bot.env $D/unstick4.ts 2>&1 | grep -E "^Pos" | tail -1
    fails=$((fails+1)); backoff druid_herbs; continue
  fi
  fails=0; n=$((n+1))
  sleep 20
  if [ $((n % 3)) -eq 0 ] && [ "$(herblore)" -ge 38 ]; then
    echo "=== $(date) brew"
    STEP=bank run $D/druid_herbs.ts 2>&1 | grep -vE "DEBUG|BotSDK" | tail -3
    MAX_MINUTES=40 run $D/brew.ts > $D/brew.log 2>&1
    grep -vE "DEBUG|BotSDK" $D/brew.log | grep -E "^(bank|unf|grass|mix|DONE)|Error" | tail -8
    # List them at 1gp for sam's black dragon restock (black_dragons.ts buys them on the GE).
    run bots/shared/ge.ts MODE=sell 'ITEMS=^prayer potion\(\d\)$:all' 2>&1 | grep -E "^sell|Error"
    # Antipoison for sam's KBD trips: marrentill from the druids + unicorn horn dust, listed at 1gp.
    HORNS=28 STEP=unicorns MAX_MINUTES=20 run $D/kbd_pots.ts 2>&1 | grep -vE "DEBUG|BotSDK|^\[|^> " | tail -2
    STEP=brew MAX_MINUTES=20 run $D/kbd_pots.ts 2>&1 | grep -vE "DEBUG|BotSDK|^\[|^> " | tail -2
    run bots/shared/ge.ts MODE=sell 'ITEMS=^antipoison\(\d\)$:all,^prayer potion\(\d\)$:all' 2>&1 | grep -E "^sell|Error"
    if grep -q "^DONE" $D/brew.log; then echo "=== $(date) brew ok"; else fails=$((fails+1)); backoff brew; fi
    sleep 20
  fi
done
