# sam Lab Log

## Session 1

### Goals
-

### Observations
-

### Next Steps

### Possible SDK Bugs or Improvements:
-

## Session 5 (2026-10-27): 500k from samwood, rune gear, Lost City

### Observations
- Woodcutting (`wait_gift.ts`): normal trees N of Edgeville bank (3090, 3503), (3103, 3511); willows E at
  (3111, 3487), (3113, 3494). Bronze axe, 25x XP: WC 1 -> 36 in under 3 minutes, 40 at 3.6 min.
- `wait_gift.ts` chops while waiting and calls `bot.trade(FROM, { want: [] })` whenever FROM is in view;
  every 2 min (or on chat from FROM) it stands at the bank to look. DMs FROM on start.
- Lost City from server data (`quests/quest_zanaris`, `lost_city.ts`):
  - Start: "Warrior" in the Lumbridge swamp camp (3145, 3202): "What are you camped here for?" >
    "What makes you think it's out here?" > "If it's hidden how..." > "Looks like you don't know either."
  - Leprechaun tree "Tree" (3138, 3212), op Chop with an axe: Shamus spawns; "How does it fit in a shed then?".
  - Knife ground spawn in Lumbridge (3224, 3202).
  - Entrana monks (Port Sarim, 3046, 3236) refuse ANY weapon/armour/axe/pickaxe/cape/gloves/shield, worn or held.
    Ships land on L1; cross the gangplank. Ladder (2820, 3374) with the Cave monk: "Well that is a risk I will
    have to take." -> (2822, 9774), prayer drained by 95%. One-way: exit is the Magic door (2874, 9750) -> Wilderness (3250, 3772).
  - No axe allowed on the boat: Entrana dungeon Zombies (2842..2849, 9756..9766) drop a bronze axe 50/128.
  - Dramen tree (2860, 9734) needs WC 36; first chop spawns the Tree spirit (att 90, str 95, def 80, 85 HP, crush).
    After it dies, each chop gives a branch; knife on branch (Crafting 31) -> Dramen staff.
  - Quest completes on opening the swamp shed Door (3202, 3169) with the Dramen staff *wielded* -> Zanaris.
  - Jakut (3252, 9572): "Yes please." opens the shop; dragon longsword base 100000 (stock 2), dragon dagger too.
- Shops: Oziach rune platebody base 65000; Scavvo (Champions' Guild L1, (3191, 3351)) rune platelegs 64000,
  rune longsword 32000, rune chainbody, rune mace. No shop stocks amulets of strength/power (Brimhaven's
  amulet shop starts empty), so the neck slot is samwood's job.
- Got 500k from samwood by trade at Edgeville (`wait_gift.ts`, WC 1 -> 45 meanwhile). Bank 512006.
- Bought: rune platebody from Oziach **84500** (130% of base), rune platelegs from Scavvo **64000**. Both worn.
  Skipped the rune longsword (41.6k) as the dragon longsword is next. 363.5k gp left (carried).
- Champions' Guild staircase (3188, 3355): "I can't reach that!" from (3187, 3355); climb from (3190, 3356).
- Unattended from here: `lost_city_loop.sh` runs `lost_city.ts` (resumes from `lost_city_progress.json`,
  15 tries), then `dragon_loop.sh`. Log: `lost_city_loop.log`. lost_city.ts is untested past this point.

## Dragon longsword (2026-10-27)
- samherb's uncut diamond (druid drop) -> sam via GIFT_READY trade at Edgeville. Chisel from Lumbridge general store.
- Zanaris: the Door man at the east market door (3238, 9558) takes one cut diamond (choose "Okay..."); free from the east side.
  Jakut sold the dragon longsword for ~99k (coins 440k -> 341k). Exit ladder (3222, 9588) -> Lumbridge swamp.
- `zanaris_run.sh` ran `lost_city.ts` steps diamond -> zanaris -> jakut -> leave unattended, then restarted dragon_loop.sh.

## 2026-10-28: King Black Dragon attempt (kbd.ts) - not ready yet
- Route works: Wilderness ladder (3017, 3849) -> (3069, 10255), lever (3067, 10253) -> lair (2717, 9802).
  Out: lair lever (2717, 9801) at the south end (walk there first, the KBD drags you ~20 tiles north) -> ladder (3069, 10256).
- Result: 20 food gone, 0 kills, prayer 99 -> 0. KBD defence 240 (stab def 70) vs Attack 83: ~1 hit in 6,
  ~5 min per kill. Toxic breath poison then killed sam at Edgeville with 21 HP; lost rune helm/body/legs
  (death drops last 200 ticks, Lumbridge respawn is too far). Rebought body (Oziach 84.5k) + legs (Scavvo 64k).
- Before retrying: Attack 90+, prayer potions, antipoison, super attack/strength, 28 food. Leave at hp < 50 with no food.
- Back on green dragons with an adamant full helm until test1 smiths a rune one.
- 2026-10-28: kbd.ts takes SUPER_ATT=1 SUPER_STR=1 ANTIPOISON=2 from the bank, re-drinks a boost when it drops
  to base+3, and drinks antipoison on a new "poisoned" message (also breaks out of the fight wait for it).
  green_dragons.ts banks the whole inventory before a GIFT_READY trade (test1 sends 26 potions at a time).

## 2026-10-28 - black dragons (Taverley Dungeon)
- `black_dragons.ts` + `black_loop.sh`. Dusty key: Jailer always drops the jail key; Velrak's cell door (2931, 9690);
  key falls on the floor if the pack is full. Gate (2924, 9803) is a west-edge wall: in = use key from (2924, 9803),
  out = open from (2923, 9803). Walks never cross it themselves.
- Prayer recharge: Taverley Altar of Guthix (2925, 3483), stand at (2926, 3480).
- **Died on the first test**: after prayer ran out, one black dragon ate 17 sharks. The script now leaves at prayer <= 12
  with no potions (so ~1 kill per trip) and stops the loop on a death.
- Duke Horacio's shield is called "Dragonfire shield" here; free again whenever none is held or worn.
- GE: `restockGE()` buys prayer potions (and sharks when the bank has < 100) from fleet 1gp listings, every 30 min max.
- Gave samherb a spare shield and samrange 50k coins.

## 2026-11-18 - death of 2026-10-30 and the food-safety fix
- Cause: round 3 trip 1 fought kill 218 with 3 lobsters (LEAVE_FOOD was 3, and the check only runs out of combat),
  ate them all, left at "no food" hp 54 with protection off (`finally protect(false)`) and died on the way out
  ("The gate locks shut behind you" then "Oh dear you are dead!"). The next trip didn't notice: its GE restock failed
  (dead/respawned far from Varrock) and the round printed `done: ... hp 0`. Lost shield, rune body/legs and the dusty key.
- Recovery: 2 Dragonfire shields from the Duke (1 worn, 1 banked); banked rune platebody + platelegs re-worn
  (`wear_rune.ts`; 1 spare of each left in the bank); new dusty key via STEP=key. Bank: 484k coins, 40 lobsters, 81 prayer pots.
- black_dragons.ts: LEAVE_FOOD 8 (env), checked even mid-fight (test 1 with the old in-combat exemption fought from
  4 food to 0: an aggressive dragon always picks sam up after a kill), a trip needs MIN_FOOD=12 carried to start, Protect from Melee stays on while
  leaving through the gate and up the ladder, deaths are detected by the "you are dead" message (also on the way out
  and before a trip), and a failed GE restock ends the round.
- black_loop.sh: "not enough food" -> 6 green dragon rounds (dragon_loop.sh fishes lobsters), then back to black;
  "ge restock failed" stops the loop with flee.
- Tests: with rune body/legs + adamant helm a black dragon costs 3-6 lobsters (18 food = 2-5 kills). Test 2: 2 kills,
  left at food 7, out and banked fine (prayer ends at 0 from keeping protection on all the way up: the altar fixes it).
