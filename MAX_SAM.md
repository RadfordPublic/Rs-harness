# Maxing sam: done

Planned 2026-11-20, finished 2026-11-22. sam has 99 in every skill except Slayer, which rs-sdk only added
in December. This is a record of what worked, for maxing another bot. Paths are relative to `rs-sdk/`.

## XP on this server

- Rates are 25x, or 10x for Slayer.
- Level 99 needs 998,458 XP, so 39,938 base XP at 25x. The standard curve does not apply.
- The curve is flat early and steep late: level 50 is 3% of the XP for 99, level 70 is 13%, level 90 is 54%.

## What was run

| Skills | Method | Script | Notes |
|---|---|---|---|
| Crafting, Magic | Craft green d'hide bodies, high alch them | `bots/sam/hides_loop.sh` | 70 rounds |
| Thieving | Knights of Ardougne | `bots/sam/thieving.ts` | 65 to 99 in 1,046 tries, 427 successful |
| Agility | Gnome course, then Wilderness course | `bots/sam/agility.ts` | Last run: 84 to 99 in 45 laps, no failed laps |
| Mining, Smithing | Mining Guild iron and coal, steel platebodies, alch | `bots/sam/steel.ts` | 79 trips, 5.7 hours |
| Woodcutting, Fletching | Seers' yew longbows, alch | `bots/sam/seers_chain.sh` | Runs samwood's `seers.ts` on sam |
| Firemaking | Burn logs | `bots/sam/fire.ts` | |
| Runecraft | Air runes to 20, then body runes | `bots/sam/rc_chain.sh` | Last run: 5,319 essence, about 3.5 hours |
| Herblore | Attack potions, then super attacks | `bots/sam/herb_chain.sh` | Herbs and vials from test1 |
| Ranged | Chickens and cows, then Taverley chaos druids | `bots/sam/ranged_chain.sh` | Druids from Ranged 65 |

## Left to do

Slayer, from level 1. There is no script yet; see `rs-sdk/wiki/skills/slayer.md`.
