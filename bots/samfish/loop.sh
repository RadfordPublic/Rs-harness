#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Unattended samfish pipeline: cows (combat 30) -> thieve gp -> walk to Catherby + fish/cook/bank until 200 sharks.
# Each stage skips itself when already done, so a restart resumes. Stop: touch bots/samfish/STOP (then kill fish.ts).
cd "$(dirname "$0")/../.."
E=bots/samfish/bot.env
while [ ! -f bots/samfish/DONE ] && [ ! -f bots/samfish/STOP ]; do
  echo "=== $(date) cycle"
  STEP=cows   bun --env-file=$E bots/samfish/combat.ts
  STEP=thieve bun --env-file=$E bots/samfish/combat.ts
  STEP=run    bun --env-file=$E bots/samfish/fish.ts
  sleep 20
done
echo "=== $(date) loop exit"
