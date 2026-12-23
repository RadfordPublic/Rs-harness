# samwood Lab Log

## Session 1 (2026-10-25, local server, watched in the browser client)

### Goals
- Get combat up so Draynor's dark wizards stop attacking, then chop logs around Draynor Village.

### Observations
- Starter kit has a bronze sword, wooden shield, bronze axe and bronze pickaxe (16 slots in all).
- Cows (25x XP): Attack 20 / Strength 20 / Defence 21 (combat 24) in 12 kills.
- Dark wizards (lvl 7) stand right next to Draynor bank and ignore him at combat 24.
- Woodcutting hit 31 within the first 10 logs, so normal trees and oaks barely matter.
- Willows south of the bank (3087, 3235) confirmed: WC 45 after 20 willow logs.
- Draynor bank walk target (3092, 3245) works; openBank/deposit fine.
- The chop step wields the bronze axe (replacing the sword) and banks everything else, so all
  28 slots hold logs. Match the axe with `/(^|\s)axe$/i`: plain `/axe$/` also matches the pickaxe.

### Next Steps
- `script.ts` runs everything, or one part with `STEP=combat|chop`.
- Oak spot in `TREES` is unchecked (WC passed 15 too fast to need it).

### Possible SDK Bugs or Improvements:
-

## Session 2 (2026-10-25/26): yew longbow alch plan, phase 1 (Varrock)

### Goals
- Long-term: make yew longbows from own flax + yews at Seers' Village and high alch them
  (768gp each). Phases: 1 Varrock (gp, Magic 66, Crafting 10) -> 2 Seers' (bow strings,
  Fletching 70) -> 3 Yanille Magic Guild (nature runes) -> 4 yew longbow alch loop.

### Observations
- Local GE has no traders at all, so it can't buy or sell anything. Nature runes are only sold
  at the Magic Guild (Yanille, Magic 66) and the Mage Arena. Flax only grows in members areas
  out west (Seers' has 48 plants by the bank).
- General stores pay cost x (40% - 3% per item they hold), recovering over a few minutes.
  Yew logs (160): ~400gp per 9 sold. Varrock (3218,3415) and Edgeville (3080,3511) alternated
  give ~400gp per ~10 min trip. Edgeville's shop door can be shut ("I can't reach that!").
- Yews near Varrock: north of the palace (3204,3504) (3208,3500) (3221,3504), church (3248,3472),
  NE (3266,3493) (3270,3470), east (3304,3469); Edgeville (3085,3468) (3085,3480). They respawn
  slowly, so rotate patches. Bronze axe is very slow on yews (12/256 at 99); steel (Bob's, 200gp)
  doubles it.
- Zaff (3203,3433) sells staffs of air and fire (1500gp). Aubury (3253,3402) sells mind/air/chaos.
  Rune prices climb ~1% per rune bought, so big orders average far above base.
- Magic with 25x XP: Wind Strike on cows 1 -> 62 in ~480 casts. Fire Bolt (staff of fire,
  3 air + 1 chaos) 62 -> 66 in 31 casts. Magic 66 reached.

- Crafting 10: shear Lumbridge sheep, spin on the castle wheel. A shut door on L1 blocks the
  wheel's south tile (3209,3211); open it first. 20 balls of wool -> Crafting 11.

## Session 2, phases 2-4 (Seers' Village, Yanille)

### Observations
- Walk Draynor -> Seers' bank via Falador, Taverley and White Wolf Mountain: arrived with 41/44 HP.
- Seers' has it all near the bank (2725,3491): normal trees/oaks/maples beside it, willows just
  north, yews (2705,3459) (2705,3464) (2714,3459), flax field (2738,3440), spinning wheel up the
  ladder (2715,3470) at (2711,3471) L1. ~25 bow strings per flax run.
- A knife-on-logs sent straight after closing the bank is dropped ("Fletching dialog did not
  open"); wait 2 ticks. Unstrung and strung bows share a name ("Maple longbow"): use item ids.
- Fletching 1 -> 73 at 25x: 25 logs of arrow shafts (-> 25), then strung longbows, willow
  shortbows/longbows and maple longbows, 74 bows banked.
- Magic Guild (doors 2584,3087-3088; stairs 2590,3089; Magic Store owner 2595,3087 L1). High
  alch works on bank notes, so take the bows as notes and alternate buy natures / alch there:
  74 bows -> 16,959gp. Nature runes climb ~1% per rune bought: 270 cost ~16.7k (~62 avg).
- Yew longbow loop: 12 per batch -> 9,216gp (768 each). Magic 66 -> 78 from alching so far.
- Over ~20h the loop alched ~1,900 yew longbows (Magic 99, ~1.46M gp banked). Natures bought
  300 at a time cost ~50gp each. A live server script reload ("Packing changes") left bogus
  collision south of Seers' bank (bot boxed into a few tiles); restarting the server fixed it.

### Next Steps
- `seers.ts STEP=loop` runs the yew longbow loop forever and fetches natures from Yanille when
  they run out. Buying natures in smaller lots per visit (they restock) would cut their price.
- Later: magic longbows (Fletching 85, 1536gp alch); magic trees south of Seers' (2690-2698, 3396-3427).

## Session 3 (2026-10-27): 500k to sam, back to the alch loop, amulet research

### Observations
- `give.ts` (STEP=give): banked everything at Seers', took 500,000 gp, one `walkTo(..., {timeout: 15 min})`
  reached Edgeville bank (3092,3490) on the first try with HP 44/44, then `serveTrades({from: /^sam$/i})`.
  Sam opened the trade within minutes: "gave Coins x500000, received nothing". Bank 1,360,927 -> 860,927 gp.
- `give.ts STEP=back` walks Edgeville -> Seers' in one go and re-withdraws knife, steel axe and nature
  runes (seers.ts loop keeps them in the inventory but never withdraws the knife or axe itself).
- Loop restarted: `STEP=loop seers.ts`, output in `bots/samwood/loop.log`.

### Amulet for a melee fighter (server data, not executed yet)
Stats (skill_magic/configs/enchanted_jewelry.obj): strength (ruby) +10 str; power (diamond) +6 all
att/def, +6 str, +1 pray; glory (dragonstone) +10 att, +3 def, +6 str, +3 pray. Glory > strength >= power
for Sam; strength is the realistic first one.

Make: gold bar + cut gem + amulet mould at a furnace (Crafting: ruby 50, diamond 70, dragonstone 80;
samwood has 94), string with a ball of wool, enchant (Magic 99): lvl-3 ruby = 5 fire + 1 cosmic (staff of
fire covers the fire), lvl-4 diamond = 10 earth + 1 cosmic, lvl-5 dragonstone = 15 earth + 15 water +
1 cosmic. One cosmic per amulet.

Sources on this server:
- **Gems are the bottleneck.** Every gem shop (Al Kharid/Falador gem traders, Brimhaven amulet shop) has
  stock 0 for ruby/diamond/strength/power amulets; only sapphire/emerald are stocked. No shop sells
  dragonstone. Ardougne gem stall: Thieving 75, 600-tick respawn, ruby 5/128 per steal (useless).
  Random gem while mining: 1/256 per ore, then ruby 8/128, diamond 2/128 (1/4096 and 1/16384 per ore).
  Monster `randomjewel` table: same split; green dragons hit it 5/128 (ruby ~1/410 kills).
  Gem rocks (Mining 40, ruby 5/128, diamond 4/128 per gem) are only in Shilo Village (quest: Jungle Potion,
  Druidic Ritual, Agility 32, Crafting 20). Dragonstone: crystal chest (Taverley) or ultra-rare table only.
- **Gold bars**: no shop stock (Dwarven Mine shop has 0). test1 (Mining 99) mines gold ore (Mining 40;
  Crafting Guild needs Crafting 40, or Rimmington/Al Kharid area) and smelts it (needs Smithing 40;
  samwood has Smithing 1). One bar per amulet.
- **Amulet mould**: Al Kharid crafting shop (Dommik) and Rimmington crafting shop, stock 2.
- **Cosmic runes**: Mage Arena rune shop (Lundail) stocks 20 but is deep Wilderness behind the Mage Arena
  minigame. Easier: hill giants, moss giants, hobgoblins, ice warriors, skeletons drop 2 cosmics at a few/128;
  samwood can kill hill giants (Edgeville dungeon) with Fire Blast for one cosmic per amulet.

### Plan (when asked)
1. Collect: sam banks every uncut ruby/diamond/dragonstone from his dragon trips; test1 smelts 3 gold bars;
   samwood kills hill giants with fire spells until 2+ cosmic runes drop; buy an amulet mould at Al Kharid.
2. If no ruby within a few hundred dragon kills: test1 does Shilo Village and mines gem rocks
   (~1 ruby per 26 gems, diamond per 32) - the only steady ruby/diamond source.
3. samwood: cut gem (chisel), gold bar + gem at a furnace with the mould, string with wool (spin at
   Seers' wheel), cast enchant (lvl 3 for ruby with the staff of fire on), trade to sam at Edgeville.
4. Upgrade order: strength (ruby) -> glory once a dragonstone turns up; skip power (worse than glory, about
   equal to strength for max hit).
- Loop runs detached via `nohup bash bots/samwood/run_loop.sh` (auto-restart 60s after any exit), appending to loop.log. Stop: kill the PID in loop.pid, then its `bun ... seers.ts` child. seers.ts openBank now climbs down first if resumed upstairs (a restart at the wheel used to fail forever).

## 2026-10-28 GE test
- Bought 2 sharks off the GE at 1gp (bid 5, refunded 8gp). Killed a leftover `weapon_run.sh` loop that kept restarting `seers.ts` alongside `run_loop.sh`.

## 2026-11-18 Nature runes kept running out
- Cause: `buyNatures()` only bought in full lots of 10 (`stock.count < 10` -> stop) and only while the
  Magic Guild price was <= 60. The store's stock is shared with the other bots, so most Yanille trips bought
  0 or 10 natures and samwood walked Seers' <-> Yanille for ~10 alchs each (log: "bought 0 natures to take home").
- Fix (seers.ts): partial lots (min(10, stock)), count what actually arrived, MAX_NATURE_PRICE 60 -> 250
  (alch = 768 gp, still ~500 profit), NATURE_STOCK 300 -> 1000, and if it holds < NATURE_MIN (100) it waits
  upstairs at the store up to NATURE_WAIT (30) min, buying as it restocks, instead of walking home with a handful.
  Logs `natures: stock N at P gp` when a buy stops. Local GE has no traders for runes.
- Gave samrange 100,000 gp at Edgeville for steel arrows (druid_start.sh GIVE=100000).
- give.ts STEP=give now climbs down first (the stopped alch loop had left samwood upstairs at the wheel: 'No banker NPC or bank booth found nearby'). Loop restarted afterwards via druid_start.sh.
