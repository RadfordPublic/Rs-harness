#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# Unattended: Lost City (resumes from lost_city_progress.json, retries) then the green dragon loop. From rs-sdk/:
#   nohup bash bots/sam/lost_city_loop.sh &   -> log bots/sam/lost_city_loop.log; stop: kill the PID in bots/sam/lost_city_loop.pid
cd "$(dirname "$0")/../.." || exit 1
LOG=bots/sam/lost_city_loop.log
echo $$ > bots/sam/lost_city_loop.pid
for ((i = 1; i <= ${TRIES:-15}; i++)); do
    echo "=== lost city attempt $i $(date) ===" >> "$LOG"
    timeout 7200 bun --env-file=bots/sam/bot.env bots/sam/lost_city.ts 2>&1 | grep --line-buffered -v '^\[' >> "$LOG"
    grep -q '"done":"jakut"' bots/sam/lost_city_progress.json 2>/dev/null && break
    sleep 30
done
if grep -q '"done":"jakut"' bots/sam/lost_city_progress.json 2>/dev/null; then
    echo "=== LOST CITY DONE, starting dragon loop $(date) ===" >> "$LOG"
    for ((r = 1; r <= ${DRAGON_RUNS:-10}; r++)); do ROUNDS=5 LOG=$LOG bash bots/sam/dragon_loop.sh >> "$LOG" 2>&1; sleep 60; done
else
    echo "=== LOST CITY GAVE UP after $TRIES tries $(date) ===" >> "$LOG"
fi
echo "=== loop finished $(date) ===" >> "$LOG"
