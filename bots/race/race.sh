#!/usr/bin/env bash
# The three-model race. From rs-sdk/, with the server up and a client window for each racer:
#   HOURS=2 JOB_MINUTES=20 bash bots/race/race.sh
# A racer that crashes restarts and carries on. A new race needs new accounts (the server keeps its own copy of old ones): change race2 here, in racer.ts and in tools/highlights/index.ts, and clear the logs.
. bots/shared/busy.sh
for m in haiku sonnet opus; do
  ( for try in 1 2 3 4 5 6 7 8 9 10; do
      MODEL=$m bun --env-file=bots/race2$m/bot.env bots/race/racer.ts >> bots/race/$m.log 2>&1
      grep -q "^race over" bots/race/$m.log && break
      sleep 30
    done ) &
done
wait
