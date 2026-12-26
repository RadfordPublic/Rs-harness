#!/usr/bin/env bash
# The three-model race: PLAN minutes to plan, then HOURS to carry it out. From rs-sdk/, with the server up and a client window for each racer:
#   RACE=race5 PLAN=5 HOURS=4 CALLS=20 bash bots/race/race.sh
# A racer that crashes restarts and carries on. A new race needs new accounts (the server keeps its own copy of old ones): make them with create-bot.ts, set RACE, and show it in tools/highlights/index.ts.
. bots/shared/busy.sh
export RACE=${RACE:-race5} START=${START:-$(( ($(date +%s) + 120) * 1000 ))}   # one clock for all three; the first two minutes are for getting off Tutorial Island
for m in haiku sonnet opus; do
  ( for try in 1 2 3 4 5 6 7 8 9 10; do
      MODEL=$m bun --env-file=bots/$RACE$m/bot.env bots/race/racer.ts >> bots/race/$RACE$m.log 2>&1
      grep -q "^race over" bots/race/$RACE$m.log && break
      sleep 30
    done ) &
done
wait
