# Maxing sam (99 in every skill)

Written 2026-11-20. This is a plan only: nothing has been run or changed.
Paths are relative to `rs-sdk/`. Every run goes through `. bots/shared/busy.sh` and
`bun --env-file=bots/sam/bot.env ...`, including runs of another bot's script on sam.

## The maths

- XP is 25x. Level 99 needs 998,458 XP, which is **39,938 base XP** (the XP an action gives before the 25x).
- The curve uses 2^(level/10), so it is flat early and steep late:
  - level 50 = 3% of the XP for 99,
  - level 70 = 13%,
  - level 90 = 54%.
- In practice, the first 50 levels of any skill take minutes. Every hour estimate below is dominated by the last ten levels.

| Skill | Now | Base XP to 99 | Method | Hours |
|---|---|---|---|---|
| Crafting | 91 | 16.8k | Green d'hide bodies | (shared with Magic) |
| Magic | 78 | 30.2k | High alch those bodies | 3.5 |
| Herblore | 28 | 39.7k | Super attack (irit) | 2 |
| Thieving | 65 | 36.0k | Knights of Ardougne | 1 |
| Agility | 1 | 39.9k | Gnome course, then the Wilderness course | 2 |
| Woodcutting | 45 | 39.0k | Seers' Village | 4 |
| Fletching | 1 | 39.9k | Seers' Village | (shared with Woodcutting) |
| Firemaking | 1 | 39.9k | Willows from samwood | 1 |
| Runecraft | 1 | 39.9k | Body runes | 3.5 |
| Ranged | 1 | 39.9k | Cows, then chaos druids | 3 |
| Mining | 65 | 36.0k | Mining Guild iron and coal | (shared with Smithing) |
| Smithing | 46 | 38.9k | Steel platebodies | 7.5 |

**Total: about 28 hours of sam's time.** Already 99: Attack, Strength, Defence, Hitpoints, Prayer, Cooking and Fishing.

## Per skill

### Crafting 91 and Magic 78: craft green d'hide bodies, then high alch them

- **Method.** This is the craft-and-alch tail of `dragon_loop.sh`:
  - `STEP=dhide bots/sam/magic.ts` takes one inventory of hides at Al Kharid, tans them and crafts about 8 bodies.
  - `STEP=alch` then high alchs those bodies.
  - Run that pair on a loop over the banked hides. No new code is needed.
- **Numbers.**
  - Magic needs about 464 alchs, which is about 58 rounds.
  - Crafting reaches 99 after about 90 bodies, early in the run.
  - It uses about 1,392 of sam's own 1,629 green hides. The 409 black hides are kept for samrange's body.
- **Supplies.**
  - 464 nature runes: sam has 1,137.
  - About 28k gp for tanning.
  - About 95 thread: sam has only 20. Buy 100 at Dommik's in Al Kharid, which sells thread at 1 gp.
- **Result.** Both skills hit 99, and the run makes a profit.

### Herblore 28: attack potions, then super attacks

- **Method.**
  1. About 27 attack potions (guam and eye of newt, 25 base XP each) take sam to level 45.
  2. About 390 super attacks (irit and eye of newt, 100 base XP each) finish the skill.
  - Reuse the brew step of test1's `herb/kbd_pots.ts`, which already makes super attacks from irit and Jatix's eyes of newt.
- **Supplies.**
  - **test1 supplies the herbs and vials:** about 420 irit (of its 692), 30 guam and about 420 vials of water (of its 1,108).
  - Eyes of newt come from Jatix in Taverley (stock 800, 3 gp).
  - Transfer by trade at Edgeville. It is not a sale, and it involves no runes.
- **Result.** The ~390 super attacks feed straight into `kbd.ts` (`SUPER_ATT`) for the KBD retry.

### Thieving 65: Knights of Ardougne

- **Method.** Pickpocket the Knights of Ardougne in the East Ardougne market: 84.3 base XP each, with a success chance near 0.7 to 0.9 at this level.
  - About 430 successes, which is about 550 attempts.
  - Paladins (151.8 XP each, level 70) succeed less than half the time and stun for 8 ticks, so knights stay ahead.
- **Script.** Base it on the loop in `bots/sam/money.ts`, using `bot.pickpocketNpc`.
- **Supplies.** 10 sharks from samfish (stuns hit for 3).
- **Result.** About 1 hour, and about 21k gp.

### Agility 1: Gnome Stronghold course, then the Wilderness course

- **Gnome course** (86.5 base XP per lap): about 18 laps to level 52.
- **Wilderness course:**
  - 601 base XP per lap, which is 15k real XP.
  - About 64 laps to 99, roughly 1.5 hours.
  - At combat 126, sam is safe here. The only other players are fleet bots.
- **Script.** A new script. The course objects are in `server/content/scripts/skill_agility/configs/*.loc`, and the XP values are in the `.rs2` files next to them.
- **Not this route.** The Barbarian course needs the Barcrawl miniquest, so skip it.
- **Supplies.** 10 sharks for failed obstacles.
- **Side benefit.** Faster run-energy regen speeds up every dragon trip.

### Woodcutting 45 and Fletching 1: samwood's Seers' Village loop, run on sam

- **Method.** samwood's proven `bots/samwood/seers.ts`:
  1. `STEP=travel`.
  2. `STEP=fletch`: flax to bow strings, then Fletching 1 to 70. samwood did 1 to 73 in well under an hour.
  3. `STEP=loop`: chop yews, cut and string yew longbows, high alch them.
- **Numbers.**
  - Woodcutting needs about 25 willows, then about 213 yews.
  - Fletching needs about 222 strung yew longbows above level 73.
  - Every alch also adds Magic XP and 768 gp.
- **Supplies.**
  - Nature runes: take 400 from sam's bank, so the script does not walk to Yanille.
  - Bring a knife and a steel axe.
- **Caveats.**
  - Check that Woodcutting is at least 60 before `STEP=loop`.
  - sam and samwood would share the same yews, so samwood's income drops while this phase runs.

### Firemaking 1: burn willows from samwood

- **Method.**
  - sam's 12 normal logs take him to about 15.
  - After that, willows (60 base XP each) carry him to 99: about 666 willows in all.
  - samwood has **605 willow logs**, and sam has 10. Top up the last ~50 with maples or yews from the Seers' phase.
- **Script.** A new, small script using `bot.burnLogs`: take 27 logs and a tinderbox from Seers' or Edgeville bank, light them in a line, and bank again.
- **Result.** About 1 hour.

### Runecraft 1: air runes, then body runes

- **Method.** test1's `bots/test1/craft_runes.ts` already has the body-altar route out of Edgeville bank, which is sam's home bank.
  1. `RUNE=air LEVEL=20`: about 25 essence. sam already owns an air talisman.
  2. `RUNE=body`: 7.5 base XP per essence, about 5,325 essence to 99.
- **Supplies.**
  - **test1's 5,941 rune essence covers all of it.** Transfer by trade at Edgeville, not through the GE.
  - test1's body talisman.
- **Rate.** test1 managed about 1 minute per trip at 27 essence, so about 200 trips, roughly 3.5 hours.
- **Output.** About 5,900 body runes, which go to sam's bank. They are a byproduct and are never sold.

### Ranged 1: cows, then chaos druids

- **Method.**
  1. samrange's `bots/samrange/train.ts` uses chickens, then cows, with arrows from Lowe's. It went from Ranged 1 to 23 in 3 minutes. Run it to about 40.
  2. Then samrange's `bots/samrange/druids.ts`:
     - It already supports a magic shortbow and rune arrows, and it picks ammo back up.
     - A druid is about 2k XP, so roughly 490 kills at about 280 kills per hour.
- **Supplies.**
  - **samwood** cuts one magic log and fletches a magic shortbow (Fletching 99, Woodcutting 99), and funds about 1,500 adamant or rune arrows from Dargaud's in the Ranging Guild (Ranged 40).
  - samfish sends sharks.
- **Result.** About 3 hours, plus about 200 herbs (including ranarr) that go to test1's prayer potions.
- **Coordination.** Use a druid spot the other bots aren't on: samrange is in Taverley Dungeon, and test1's herb loop uses Edgeville Dungeon.

### Mining 65 and Smithing 46: steel from the Mining Guild

- **Why steel.**
  - No shop on this server stocks ore or bars.
  - Steel gives the most XP per ore mined: 17.5 smelting plus 37.5 smithing (a platebody is 5 bars) is 55 base XP per bar, from 3 ores.
  - Mithril only gives about 16 base XP per ore, and its rocks respawn slowly.
- **Numbers.**
  - About 709 steel bars, which means mining about 709 iron and 1,418 coal.
  - That mining is 2.4M real XP, so **Mining reaches 99 on the way.**
- **Route.**
  1. Mine in the Mining Guild (Mining 60).
  2. Bank at Falador east.
  3. Smelt at the Falador furnace.
  4. Smith steel platebodies at an anvil. `smithAtAnvil` needs a retry 3 ticks after a smith (test1's lab log).
  - The steel platebodies get high alched: more gp, and more Magic if it is still short.
- **Supplies.** A rune pickaxe from Nurmof (32k gp; samwood pays) and a hammer.
- **Result.** About 7.5 hours.
- **Payoff for PvM.** At **Smithing 99, sam can smith rune platebodies and platelegs**. test1, at 97, can't. That cuts the cost of a death for sam and samherb.

## How it fits around the dragon loops

- **PvM still comes first.** Run the skills in blocks, at three kinds of moments:
  - when the black-dragon loop is blocked anyway (no prayer potions on the GE, or short on food),
  - overnight,
  - in a skill block after every N PvM rounds.
- **Stopping cleanly.**
  - `black_loop.sh` checks `bots/sam/STOP` between rounds.
  - `dragon_loop.sh` does not check it. That matters right now: `bots/sam/GREEN` is set, so `black_loop.sh` hands off to `dragon_loop.sh` for 500 rounds.
  - Before the first skill block, add the same STOP check to `dragon_loop.sh` (with the user's OK). Then a skill block always starts at a bank, never among dragons.
- **Build an orchestrator.** Write `bots/sam/max_loop.sh`. It would:
  - run `ROUNDS=6` of PvM,
  - then run one skill block from a queue (one phase, or 1 hour),
  - repeat.
  - Each skill script exits cleanly when its target level is reached.
- **Safe outside the Wilderness.** Crafting/Magic, Herblore, Runecraft, Woodcutting, Fletching, Firemaking and Smithing never leave the safe zone, so a crash there costs nothing.
- **Use `flee.ts` on failure.** The Agility (Wilderness) and Ranged (druids) blocks must run `bots/shared/flee.ts` when they fail, just like the dragon loops do.
- **Watch the shared supplies.**
  - Super attacks from the Herblore phase go to the KBD.
  - Ranarr from the Ranged phase goes to test1.
  - Don't take vials or ranarr that test1's prayer-potion brewing needs: sam uses irit, not ranarr.

## Phases (in priority order)

1. **Crafting and Magic** (3.5 h): `hides_loop.sh`, using existing scripts and only sam's own supplies.
2. **Herblore** (2 h): needs test1's irit and vials. Its output (super attacks) unblocks the KBD.
3. **Thieving** (1 h), then **Agility** (2 h): no supplies. Agility speeds up every later trip.
4. **Mining and Smithing** (7.5 h): unlocks rune platebodies and platelegs for the fleet.
5. **Woodcutting, Fletching and Firemaking** (5 h): `seers.ts` on sam, plus samwood's willows.
6. **Runecraft** (3.5 h): test1's essence and body talisman.
7. **Ranged** (3 h): samwood's magic shortbow, funded arrows. Do it last, because it competes for druids.

## First script to write: `bots/sam/hides_loop.sh`

```bash
#!/usr/bin/env bash
. bots/shared/busy.sh
# Crafting + Magic to 99 from banked green hides: tan/craft at Al Kharid, then high alch.
#   nohup bash bots/sam/hides_loop.sh >> bots/sam/hides_loop.log 2>&1 &   (stop: touch bots/sam/STOP)
set -o pipefail
run() { bun --env-file=bots/sam/bot.env "$@" 2>&1 | grep --line-buffered -v '^\['; }
for ((r = 1; r <= ${ROUNDS:-70}; r++)); do
    [[ -e bots/sam/STOP ]] && { echo "STOP file"; rm -f bots/sam/STOP; exit 0; }
    echo "=== hides round $r $(date) ==="
    out=$(STEP=dhide run bots/sam/magic.ts) || { echo "dhide failed"; echo "$out" | tail -5; exit 1; }
    grep -q "hides: 0" <<<"$out" && { echo "out of hides"; exit 0; }
    STEP=alch run bots/sam/magic.ts | tail -2 || { echo "alch failed"; exit 1; }
done
```

Before running it:
- Buy about 100 thread at Dommik's.
- Confirm that `magic.ts STEP=alch` reports the Magic level, so the loop can stop at 99. Otherwise `ROUNDS=60` covers it.
- Stop sam's current dragon loop between rounds, with the user's OK.
