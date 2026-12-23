# samherb Lab Log

Role: the fleet's apothecary (STRATEGY.md). Prayer potions first, then super attack / super strength, for sam.

## Session 1 (2026-10-27)

### Goals
- Skip tutorial, train Att/Str/Def on cows, Druidic Ritual, research herblore, start the herb loop.

### Scripts (copied from sam / test1 and adapted)
- `script.ts` - skip tutorial + print state.
- `cow_train.ts` - from sam's cow_farm.ts: lowest of Att/Str/Def until TARGET, buries bones, no banking.
- `druidic_ritual.ts`, `lib.ts`, `find_spawn.ts` - sam's, unchanged.
- `supplies.ts` - test1's net/fish/cook food loop (Draynor shrimps, Lumbridge range).

### Herblore plan (from server data, server/content/scripts)

**Recipes** (`skill_herblore/configs/brewing/brew_potion.struct`; exp is in tenths, x25 server rate):

| Potion | Unf. potion (herb + vial of water) | Secondary | Level | XP (x25) |
|---|---|---|---|---|
| Attack | guam (lvl 3) | eye of newt | 3 | 625 |
| Strength | tarromin (12) | limpwurt root | 12 | 1250 |
| Restore | harralander (22) | red spiders' eggs | 22 | 1562 |
| **Prayer** | **ranarr (30)** | **snape grass** | **38** | 2187 |
| Super attack | irit (45) | eye of newt | 45 | 2500 |
| Super strength | kwuarm (55) | limpwurt root | 55 | 3125 |

Unfinished potions give no xp. Herbs drop as unidentified "Herb" (option **Identify**, not "Clean").
Identify levels (`herbs.obj`): guam 3, marrentill 5, tarromin 11, harralander 20, **ranarr 25**,
irit 40, avantoe 48, kwuarm 54, cadantine 65, lantadyme 67, dwarf weed 70.

**Herbs: chaos druids** (`drop tables/scripts/chaos_druid.rs2`, level 13, 20 HP): 35/128 one herb,
11/128 two herbs = **0.45 herbs/kill**. Also 7/128 2 law runes, 10/128 vial of water, 1/128 snape grass,
1/128 nature x3. Herb table (`shared_droptables.rs2` randomherb, out of 128): guam 32, marrentill 24,
tarromin 18, harralander 14, **ranarr 11**, irit 8, avantoe 6, kwuarm 5, cadantine 4, lantadyme 3, dwarf 3.
=> ranarr ~1 per 26 kills, irit ~1 per 36, kwuarm ~1 per 58. **Ranarr is the bottleneck.**
Chaos druid spawns (`find_spawn.ts npc ^chaos_druid$`):
- Edgeville Dungeon: 11 at (3104-3115, 9925-9943) - densest, Edgeville bank close. Probably low Wilderness.
- Taverley Dungeon: 6 at (2929-2937, 9846-9852), near the cauldron (sam's law_hunt.ts route).
- Yanille agility dungeon (2611-2616, 9482-9525), Ardougne tower (2561-2563, 3355-3358).
Other herb sources: druids (Taverley circle) and hobgoblins/giants also drop limpwurt root.

**Secondaries**
- Snape grass: ground spawns, only 3, all at (2906, 3297), (2907, 3295), (2917, 3274) (just west of the
  Crafting Guild, south of Taverley). respawnrate=30 ticks, so ~3 per 18s.
- Eye of newt: Jatix's Herblore shop, Taverley (2899, 3427): 800 stock, also empty vials (800) and
  pestle & mortar. Betty, Port Sarim magic shop (3012, 3259): 300 eye of newt.
- Limpwurt root: no shop or ground spawn; drops from druids, hobgoblins, giants, chaos druid warriors.
- Vials of water: buy empty vials from Jatix and fill at a water source (Taverley well/fountain), or
  the Ardougne adventurer shop (vial_water 500). Chaos druids drop vials of water (10/128).
- Pestle & mortar: not needed for these recipes (snape grass and newt eyes are used as-is).

**Training route:** Druidic Ritual (250 xp x25 = 6250 -> Herblore ~22). 22 -> 38 needs ~24k xp:
identify every herb (~146 xp each on average) and brew attack potions from guams (625 each),
strength potions if limpwurt shows up. Bank every ranarr/irit/kwuarm for later.
Loop: chaos druids (also trains combat, 2000 xp/kill) -> bank at Edgeville -> Jatix for vials/newts ->
snape grass -> brew.

### Observations
- skipTutorial worked (3 dialog clicks). Lands at Lumbridge (3222, 3222). No starting coins.
- Cows: 800 combat xp per kill at 25x.

### Running counts
- Prayer potions: 0
- Herbs banked: none yet

### Unattended pipeline (started 2026-10-27, per token-budget order)
- `loop.sh` (nohup, output `bots/samherb/loop.log`): waits for the running cow_train -> cows to 30
  (marker `.done_cows`) -> `druidic_ritual.ts` up to 3 tries (`.done_ritual`) -> `druid_herbs.ts`
  (Edgeville Dungeon chaos druids, 45-min runs, forever). Counts in `herb_progress.json`.
- **Untested:** druidic_ritual on this account and druid_herbs (trapdoor/route, banking). Check loop.log first.
- Stop: `touch bots/samherb/STOP` (exits after the current run).

## 2026-10-27 dragon loop
Gift from sam: Dragonfire shield, rune longsword, 60 sharks. Test trip: 18 kills, 17 hides, 0 deaths.
`dragon_loop.sh` runs trips; when bank food < 18 it waits for samfish (SHARKS_READY), which now splits each delivery between sam and samherb.
- 2026-10-28: samherb died idle in the wilderness after its loop crashed at 10:25 (another script took the bot); lost the Dragonfire shield. sam fetched a spare from the Duke and traded it over (reshield_samherb.sh). Loops restarted.
