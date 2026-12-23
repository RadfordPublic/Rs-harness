# samfish Lab Log

## Session 1

### Goals
-

### Observations
-

### Next Steps

### Possible SDK Bugs or Improvements:
-

## 2026-10-27
- Tutorial skipped (lands Lumbridge). Walking to Catherby at combat 3 died to white wolves at (2848, 3476): they do attack.
  Lost net etc. Fix: combat.ts trains A/S/D 30 on Lumbridge cows, then pickpockets men for 150gp.
- Harry (Catherby): net 5gp, harpoon 5gp, pot 20gp; he buys raw shrimp/sardine/herring.
- Shark cook on a range: success 1->232 of 256 over levels 1-99 (cooking_generic.dbrow), so ~73% at 80, ~91% at 99
  without cooking gauntlets. Burns can't be made rare without gauntlets (Family Crest).
- loop.sh runs: cows -> thieve -> fish.ts run (go to Catherby, buy net+harpoon, net <35, tuna/swordfish <76, sharks), cook
  on the range, bank; repeats until bots/samfish/DONE (200 sharks). Progress: progress.json, log: loop.log.
- deliver.ts written (STEP=walk|all|trade|back, N, FOOD, NOTED, BACK); walk not yet tested.

## 2026-10-28 GE supply
- Sharks now go on the GE at 1gp (`shark_loop.sh` runs `bots/shared/ge.ts MODE=sell` instead of `deliver.ts`). First listing: 23 sharks; samwood bought 2 for 1gp each in a test.
