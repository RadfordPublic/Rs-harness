# samrange Lab Log

## Session 1

### Goals
-

### Observations
-

### Next Steps

### Possible SDK Bugs or Improvements:
-

## 2026-10-28 - created
- `create-bot.ts samrange --local`, `setup.ts` skips the tutorial. `train.ts`: Rapid, chickens < Ranged 15, then cows;
  picks arrows up; restocks at Lowe's (3232, 3423). 3 min test: Ranged 1 -> 23.
- 50k coins from sam (`get_gift.ts EQUIP=""` here, `spare_shields.ts STEP=give TO=samrange` on sam). Loop: `train_loop.sh`.
- Goal: Ranged 70, then black d'hide from sam's black dragons.

## 2026-11-18 Out of arrows (stopped Oct 30), re-armed
- Losses: ~1-3 arrows per druid kill. Arrow pickup only looked 10 tiles out, a pile it failed to reach was
  retried as "nearest" every loop, and a trip ending on hp low / arrows low / full / time left every arrow
  still on the ground.
- druids.ts: `lootOne()` (arrows up to 16 tiles, skips reachable=false and piles that failed once),
  `sweep()` collects remaining arrows before every walk out. Coins are now banked (not carried into the
  dungeon); `bank()` runs the Lowe's step itself once per run when arrows < RESTOCK (250) and the bank has
  >= 2000 gp. `shop()` buys in lots of 50 while stock and coins last and the price is <= MAX_ARROW_PRICE (20).
- First restock: 1011 steel arrows for 57,341 gp (avg ~57 each!) - Lowe's price climbs steeply as its stock empties, hence the cap. 42,682 gp left in the bank.
- 100,000 gp from samwood (druid_start.sh GIVE=100000). Lowe's holds ~1000 steel (12 gp base). Other steel
  arrow shops: Dargaud's (Ranging Guild, 500), Legends' Guild store (500). GE has no arrow sellers.
- 10-min test with the new pickup/sweep: 47 kills, 19 herbs, arrows 1045 -> 1016 (0.6 lost per kill, was ~2.7). druid_loop.sh restarted (nohup, >> druid_loop.log).
