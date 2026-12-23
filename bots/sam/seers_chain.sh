#!/bin/bash
. bots/shared/busy.sh  # bun waits until sam is free, so this queues behind steel.ts
# sam after steel: kit out, then samwood's seers.ts (travel, fletch to 70, then the yew alch loop, auto-restarting).
cd "$(dirname "$0")/../.."
L=bots/sam/seers.log
echo "=== chain queued $(date)" >> $L
bun --env-file=bots/sam/bot.env bots/sam/seers_prep.ts >> $L 2>&1 || { echo "=== prep failed $(date)" >> $L; exit 1; }
STEP=travel bun --env-file=bots/sam/bot.env bots/samwood/seers.ts >> $L 2>&1
STEP=fletch bun --env-file=bots/sam/bot.env bots/samwood/seers.ts >> $L 2>&1
for i in $(seq 1 20); do
  echo "=== loop start $(date)" >> $L
  STEP=loop bun --env-file=bots/sam/bot.env bots/samwood/seers.ts >> $L 2>&1
  echo "=== loop exited $? $(date)" >> $L
  sleep 60
done
