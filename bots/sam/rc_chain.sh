#!/bin/bash
# sam Runecraft phase (essence already banked via test1/give_ess.ts + sam/take_ess.ts): air to 20 (Falador), then body (Edgeville) to 99.
. bots/shared/busy.sh
cd "$(dirname "$0")/../.."
L=bots/sam/rc.log; : > $L
RUNE=air LEVEL=20 TARGET=0 bun --env-file=bots/sam/bot.env bots/test1/craft_runes.ts >> $L 2>&1
for i in 1 2 3 4 5; do
  RUNE=body LEVEL=99 TARGET=0 bun --env-file=bots/sam/bot.env bots/test1/craft_runes.ts >> $L 2>&1
  grep -q "Runecrafting 99" $L && break
  sleep 60
done
