#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# sam's Herblore phase (MAX_SAM.md): test1 hands over irit, guam and vials at Edgeville, then sam buys
# eyes of newt from Jatix and brews attack potions, then super attacks. Run from rs-sdk/.
cd "$(dirname "$0")/../.." || exit 1
L=bots/sam/herb.log
ITEMS="irit leaf:420,guam leaf:30,vial of water:450"
echo "=== herb chain $(date)" >> $L
ITEMS="$ITEMS" bun --env-file=bots/test1/bot.env bots/test1/give_items.ts >> bots/sam/herb_give.log 2>&1 &
ITEMS="$ITEMS" MINUTES=150 bun --env-file=bots/sam/bot.env bots/sam/take_items.ts >> $L 2>&1
wait
for r in 1 2 3 4; do
  echo "--- round $r $(date)" >> $L
  ATTACK_POTS=1 LIMPWURT=0 HORNS=0 STEP=shop MAX_MINUTES=90 bun --env-file=bots/sam/bot.env bots/test1/herb/kbd_pots.ts >> $L 2>&1
  ATTACK_POTS=1 STEP=brew MAX_MINUTES=120 bun --env-file=bots/sam/bot.env bots/test1/herb/kbd_pots.ts >> $L 2>&1
  grep -q "super attack: .*herb 0" <(tail -40 $L) && break
done
grep -E "^(attack potion|super attack|shop:|DONE)" $L | tail -6
bash bots/sam/kbd_loop.sh >> bots/sam/kbd_loop.log 2>&1; tail -3 bots/sam/kbd_loop.log
