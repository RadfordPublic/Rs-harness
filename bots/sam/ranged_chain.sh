#!/bin/bash
# sam Ranged phase: coins from Edgeville, chickens/cows with Lowe's arrows (train.ts) to ~40, then Taverley druids rapid.
. bots/shared/busy.sh
cd "$(dirname "$0")/../.."
L=bots/sam/ranged.log
: # prep done; GP=10000 bun --env-file=bots/sam/bot.env bots/sam/ranged_prep.ts >> $L 2>&1 || { echo "prep failed"; exit 1; }
: # train.ts done (Ranged 65) >> $L 2>&1
for i in $(seq 1 15); do
  STYLE=rapid MINUTES=120 bun --env-file=bots/sam/bot.env bots/samrange/druids.ts >> $L 2>&1
  grep -q "Ranged: 99\|Ranged 99" <(timeout 60 bun sdk/cli.ts sam 2>&1) && break
  sleep 60
done
