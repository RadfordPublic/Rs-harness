import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// The dragon square shield: buys the right half at the Legends' Guild (750,000 coins), joins it to the left half at the Seers' anvils and wears it.
// Needs Legends' Quest, 60 Smithing and a left half in the bank. Can be stopped and run again.
//   . bots/shared/busy.sh; bun --env-file=bots/sam/bot.env bots/sam/dragon_square.ts
const ITEM = { left: 2366, right: 2368, shield: 1187, hammer: 2347, coins: 995, law: 563, air: 556 };
const LOC = { doors: 2897, stairs: 1725, ladder: 1747, anvil: 2783 };
const AT = { seers: { x: 2726, z: 3491 }, anvil: { x: 2713, z: 3494 }, gate: { x: 2728, z: 3347 }, hall: { x: 2728, z: 3372 }, stairs: { x: 2731, z: 3377 }, ladder: { x: 2725, z: 3377 }, shop: { x: 2725, z: 3381 } };

await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot, go, use, tele } = q;
    const worn = () => sdk.getEquipment().some(e => e.id === ITEM.shield);
    if (!worn() && !held(ITEM.shield)) {
        await tele('camelot');
        await q.pack(AT.seers, [[ITEM.left, 1], [ITEM.hammer, 1], [ITEM.law, 1], [ITEM.air, 5]], [ITEM.right, ITEM.shield]);
        if (!held(ITEM.shield) && !held(ITEM.right)) {
            await bot.openBank(); await q.take(ITEM.coins, 760_000); await bot.closeBank();
            const inHall = () => Math.abs(me().worldX - 2728) < 14 && me().worldZ >= 3374 && me().worldZ < 3388;
            await go(AT.gate, "the Legends' Guild", 2);
            for (let i = 0; i < 6 && !inHall(); i++) {   // the doors shut again behind whoever opens them
                await go(AT.hall, 'the guild doors', 1); await sdk.sendInteractLoc(2729, 3373, LOC.doors, 1);
                await sdk.waitForCondition(() => me().worldZ >= 3373, 6_000).catch(() => {}); await sdk.waitForTicks(2);
                await sdk.sendWalk(2728, 3376); await sdk.waitForTicks(4);
            }
            if (!inHall()) throw new Error('the guild doors would not open');
            await go(AT.stairs, 'the stairs', 1); await use(LOC.stairs, 'the stairs', () => me().level === 1);
            await go(AT.ladder, 'the west ladder', 1);   // the east one goes up to the bank, walled off from the shop
            await use(LOC.ladder, 'the ladder', () => me().level === 2);
            await q.buy(ITEM.right, 1, AT.shop, /^siegfried erkle$/i, /^shield right half$/i);
            console.log(`bought the right half, ${slot(ITEM.coins)?.count ?? 0} coins left in the pack`);
            await tele('camelot');
        }
        if (!held(ITEM.shield)) { await go(AT.anvil, 'the anvil', 1); await use(LOC.anvil, 'the anvil', () => held(ITEM.shield), [], ITEM.left); }
    }
    if (!worn()) await bot.equipItem(slot(ITEM.shield)!);
    if (!worn()) throw new Error(`made, but it won't go on: ${q.last()}`);
    await q.pack(AT.seers, []);
    console.log('done: wearing the dragon square shield');
}, { timeout: 30 * 60_000 });
