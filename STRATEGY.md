# Fleet strategy

Local server, 25x XP (Slayer 10x). Rewritten 2026-12-23 from the saved characters and logs.

**Status: everything is stopped.** C: filled up and crashed the server on 2026-12-01. The first plan
(train the fleet, supply sam's PvM) is done: sam is maxed and the potion and food shortages are over.
How sam got there is in [MAX_SAM.md](MAX_SAM.md).

## The fleet (saves of 2026-12-01)

| Bot | Combat | Skills at 99 | Coins | Last doing |
|---|---|---|---|---|
| sam | 126 | All except Slayer (48 and climbing) | 3.4M | Slayer tasks (`slayer_loop.sh`), King Black Dragon between (`kbd_loop.sh`) |
| samherb | 126 | Melee, HP, Prayer (Herblore 89) | 1.0M | Green dragons (`dragon_loop.sh`), 19,354 kills, 0 deaths |
| test1 | 126 | Melee, HP, Prayer, Mining, Herblore, Runecraft (Smithing 97) | 166k | Herb and potion loop (`herb/loop.sh`) |
| samrange | 109 | Ranged, Defence, HP, Prayer | 9.5M | Taverley chaos druids (`druid_loop.sh`) |
| samwood | 69 | Magic, Woodcutting, Fletching, Crafting | 15.3M | Yew longbow alchs at Seers' (`run_loop.sh`) |
| samfish | 34 | Fishing, Cooking | 62k | Sharks at Catherby (`shark_loop.sh`) |
| samticker | 3 | None | 25 | Market news from the Varrock Grand Exchange, never leaves (`ticker_loop.sh`) |
| samnoyed | 3 | None | 25 | Annoys the others; driven by Claude, no loop |

`fouloyster` (combat 79) also has a save on this server but is not part of the fleet.

## Stock worth using

- **sam:** 34,203 sharks, 2,090 prayer potions, 1,705 antipoisons, 412 black dragonhides, 888 dragon bones.
- **samherb:** 19,391 green dragonhides, 11,212 nature runes, 2,360 dragon bones (1,886 more on the GE).
- **samrange:** about 1,000 unidentified ranarr and 10,800 other unidentified herbs.
- **test1:** 8,405 guam, 4,640 tarromin, 4,409 marrentill, 1,537 irit, 1,357 kwuarm.

## Roles

- **sam** fights bosses and does one-off crafting and smithing for the fleet, including rune platebodies
  and platelegs (Smithing 99).
- **samherb** hunts green dragons in the Wilderness.
- **test1** makes potions.
- **samrange** gathers herbs from chaos druids.
- **samwood** is the bank.
- **samfish** supplies sharks. sam's stock is large enough that this is no longer urgent.

## Before restarting

1. Check free space on C:. A full disk broke test1 on 31 October, sam on 28 November and the server on 1 December.
2. Start `server.ps1`, then one client per bot (`client.ps1 <bot>`), then the loops.
3. Watch the first round of each loop. None has been run on the December rs-sdk update yet.

## Next (suggestions, not decided)

1. **Priest in Peril for sam.** `slayer_loop.sh` trains Slayer from Vannaka's tasks now, but the Slayer Tower (and the
   abyssal whip, at 85) is behind that quest and there's no script for it. Task spots: `bots/shared/slayer_tasks.ts`.
2. **Turn stock into gp:** samherb's green hides and nature runes suit sam's craft-and-alch run (`hides_loop.sh`).
3. **samherb's body armour:** a rune platebody needs Dragon Slayer, so the rune chainbody is its best until it does the quest.

## Safety

- **One script per bot, and only with a game client.** Every loop sources `bots/shared/busy.sh`, which waits while
  another script drives the bot or while its client isn't logged in.
- **Progress files** go through `bots/shared/progress.ts`: a full disk can't empty them, and a bad one is set aside.
- **Never leave a bot idle among dragons.** That, not lost fights, caused the first deaths. The dragon loops
  run `bots/shared/flee.ts` when a round fails.
- **Leave with food in hand.** Black dragons follow you out, so `black_dragons.ts` leaves at 8 food and keeps
  protection prayer on until it is up the ladder.
- **Free replacement shields:** Duke Horacio's "Dragonfire shield" (`spare_shields.ts STEP=shields`).
- **Saves:** the Grand Exchange database holds the authoritative save of every bot that has used the GE. The
  crash left their `.sav` files empty, so never delete `rs-sdk/server/engine/data/market.sqlite*`.

## Supplies

- Suppliers list surplus on the Grand Exchange at 1gp (`bots/shared/ge.ts MODE=sell ITEMS="<regex>:all"`);
  consumers use `MODE=buy` or `geBuy()`.
- A GE claim that doesn't fit in the inventory keeps its slot. `geBuy()` banks a full inventory first for that reason.
- GE buys arrive as **bank notes**. Bank them and withdraw real items: noted potions can't be drunk.
- Gear and coins are traded at Edgeville bank with `bots/shared/get_gift.ts` (`FROM=<bot>`) or a `GIFT_READY` file.
- Never list runes.

## Rules for every bot

- Run from `rs-sdk/`: `bun --env-file=bots/<bot>/bot.env bots/<bot>/<script>.ts`.
- Helpers and scripts that several bots use live in `bots/shared/`. Import `../shared/lib`, don't copy it.
- `bots-sync.ts` doesn't carry deletions: delete a script in both `bots/` and `rs-sdk/bots/`.
- Never commit `bot.env`. Sync scripts with `bun tools/bots-sync.ts save`.
- Fleet notes go in this file. The old per-bot lab logs are in git history (before 2026-12-24).
- Token budget: no scheduled reviews. Background waiters only alert on trouble.
