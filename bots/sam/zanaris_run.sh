#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off: wait for sam's dragon loop to reach a safe step (magic.ts in Al Kharid), stop it,
# run lost_city.ts diamond -> zanaris -> jakut -> leave, then restart the dragon loop.
cd "$(dirname "$0")/../.."
until ps -ef | grep -v grep | grep -q "bots/sam/magic.ts"; do sleep 10; done
for p in $(ps -ef | grep -v grep | grep -E "dragon_loop.sh|bots/sam/magic.ts" | awk '{print $2}'); do kill $p 2>/dev/null; done
sleep 5
echo "=== $(date) zanaris run"
echo '{"done":"home"}' > bots/sam/lost_city_progress.json
for i in 1 2 3; do
  bun --env-file=bots/sam/bot.env bots/sam/lost_city.ts 2>&1 | grep -v '^\[' | grep -vE "DEBUG|BotSDK"
  grep -q '"leave"' bots/sam/lost_city_progress.json && break
  sleep 20
done
grep -q '"leave"' bots/sam/lost_city_progress.json || { echo "zanaris run failed"; exit 1; }
echo "=== $(date) back to dragons"
ROUNDS=15 nohup bash bots/sam/dragon_loop.sh >> bots/sam/dragon_loop.log 2>&1 &
