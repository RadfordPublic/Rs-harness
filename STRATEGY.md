# Fleet strategy: everything feeds Sam's PvM

Local server, 25x XP. Set 2026-10-27, rewritten 2026-10-28.

sam's melee is maxed, so XP is no longer the goal. What sam (and samherb) produce is
**dragonhide and gp**. Three things limit that:

- **Prayer.** Black dragons need protection prayer, and sam drains it in about one kill.
- **Deaths.** Each one has cost a shield, gear and hours of downtime.
- **Time away from the dragons.**

Every other bot exists to remove one of those limits.

## Where things stand (2026-10-28)

| Bot | Combat | Key skills | Doing now |
|---|---|---|---|
| sam | 126 | 99 Att/Str/Def/Pray/Cook, Fish 97, Craft 90, Magic 78 | Black dragons with prayer potions; switches to green dragons when they run out |
| samherb | 125 | 99 melee, Pray 95, Herb 89 | Green dragons, Wilderness. Getting a new shield; rune helm + chainbody coming from test1 |
| test1 | 124 | 99 melee/Mining/Runecraft, Smith 97, Herb 93, Pray 82 | Prayer potions (herb loop), with a one-off rune armour job for samherb |
| samwood | 69 | 99 Magic/WC/Fletching/Crafting | Yew longbow alch loop at Seers'; the fleet's bank (~2.6M gp) |
| samfish | 34 | 99 Fishing/Cooking | Sharks at Catherby, listed on the GE for the fleet |
| samrange | 70 | Ranged 99, HP 89 | Chaos druids in Taverley Dungeon for herbs (`druid_loop.sh`); rests at Falador bank (no food) |

## Roles

1. **sam - the fighter.**
   - Black dragons in Taverley Dungeon (`black_loop.sh`). With prayer potions that's about 7 kills
     per trip; without them, one kill per altar trip.
   - So when the bank and the GE have no potions left, the loop does 6 rounds of green dragons
     (`dragon_loop.sh`: craft and alch the hides) and then tries black dragons again.
     `touch bots/sam/GREEN` forces green dragons.
2. **samherb - the second fighter.**
   - Green dragons in the Wilderness: 216 kills in 10 trips with no armour and no prayer.
   - Wears gifted rune armour automatically at the bank (helm, chainbody, platebody, platelegs).
3. **test1 - the apothecary and armourer.**
   - Herb loop (`herb/loop.sh`): chaos druids for ranarr; every 3rd run it brews prayer potions
     (picking its own snape grass) and lists them on the GE at 1gp for sam.
   - Smiths rune armour on request: `TO=<bot> PRODUCTS="Rune full helm,Rune chainbody" rune.ts`.
     Smithing 97 covers full helm (92), chainbody (96) and kiteshield (97), but not platebody or legs (99).
   - Never sell its runes for gp.
4. **samwood - the bank.** Alch loop at Seers' (standing goal). Pays for one-offs, such as restocking
   samrange after a death.
5. **samfish - the cook.** Fishes sharks and lists them on the GE at 1gp.
6. **samrange - the ranger.**
   - A long-term project: Ranged 70 for black d'hide. sam needs Crafting 79+ to make the bodies.
   - Uses supplies rather than producing them, so it never takes priority over the fighters.
   - Avoids the dark wizards' circle south of Varrock (it died there once).

## Safety (the biggest lesson of 2026-10-28)

Both deaths came from **scripts crashing or being taken over**, not from losing fights: a bot left idle
among dragons dies. The rules now:

- **One script per bot.** Every loop sources `bots/shared/busy.sh`.
- **Run away when a round fails.** When a round fails or stops, the dragon loops run `bots/shared/flee.ts`
  before exiting: it eats and walks to Edgeville bank (Wilderness) or climbs out of Taverley Dungeon.
- **Keep the full output.** Loops save each round's raw output (samherb: `last_round.log`),
  including `[Runner]` errors, so a failed round can be diagnosed.
- **Free replacement shields.** Duke Horacio's "Dragonfire shield" is free to sam
  (`spare_shields.ts STEP=shields`); `bots/sam/reshield_samherb.sh` re-equips samherb.

## Supplies

- **Supplies go through the Grand Exchange.** Suppliers list surplus at 1gp
  (`bots/shared/ge.ts MODE=sell ITEMS="<regex>:all"`). Consumers buy with `MODE=buy` or `geBuy()`.
  GE buys arrive as **bank notes**: scripts must bank the notes and withdraw real items. Noted potions
  can't be drunk, which once left sam fighting at 0 prayer.
- One-off items (gear, coins) are traded at Edgeville bank. The receiver uses `get_gift.ts FROM=<bot>`,
  or the giver writes `bots/<receiver>/GIFT_READY` and the receiver's dragon loop picks it up.
- Never list runes.

## Next

1. **Prayer potions flowing**, then sam goes back to black dragons. Track the GE listing.
2. **Put samwood's ~2.6M gp to use.** Options:
   - Heroes' Quest for the dragon battleaxe.
   - Blue dragons (Taverley; dusty key already owned).
   - The King Black Dragon once potions flow (`bots/sam/kbd.ts` exists).
3. **samrange** reaches Ranged 70, and sam crafts black d'hide from the banked hides.

## Rules for every bot

- Run from `rs-sdk/`: `bun --env-file=bots/<bot>/bot.env bots/<bot>/<script>.ts`. Each bot needs its
  headless client (`server/webclient`: `bun src/lite/runner.ts <bot>`).
- Never commit `bot.env`. Sync scripts with `bun tools/bots-sync.ts save`.
- Write findings to the bot's `lab_log.md`. Sam's full earlier log is in
  `rs-sdk/bots/sam/lab_log_history.md`.
- Token budget: no scheduled reviews. Background waiters only alert on trouble.
