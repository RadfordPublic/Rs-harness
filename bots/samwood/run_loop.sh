#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Auto-restarting yew longbow alch loop for samwood. Stop: kill the PID in bots/samwood/loop.pid (and its bun child).
cd "$(dirname "$0")/../.."
echo $$ > bots/samwood/loop.pid
while true; do
  echo "=== start $(date)" >> bots/samwood/loop.log
  STEP=loop bun --env-file=bots/samwood/bot.env bots/samwood/seers.ts >> bots/samwood/loop.log 2>&1
  echo "=== exited $? $(date), restarting in 60s" >> bots/samwood/loop.log
  sleep 60
done
