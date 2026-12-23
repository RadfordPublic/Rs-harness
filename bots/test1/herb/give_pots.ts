import { writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../../sdk/runner';
import { helpers } from './lib';

// Hands sam the King Black Dragon potions, one inventory per trade at Edgeville bank.
// Writes bots/sam/GIFT_READY so sam's dragon loop trades on its next bank visit.
//   bun --env-file=bots/test1/bot.env bots/test1/herb/give_pots.ts     MAX_TRADES=10
const MAX_TRADES = Number(process.env.MAX_TRADES ?? 10);
const EDGE = { x: 3094, z: 3492 };
const POTS = /^(super attack|super strength|antipoison|prayer potion)\(\d\)$/i;
const GIFT_READY = join(import.meta.dir, '../../sam/GIFT_READY');

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    for (let trade = 0; trade < MAX_TRADES; trade++) {
        for (let i = 0; i < 5 && !(await h.walk(EDGE, 'edgeville bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const it of [...sdk.getInventory()].filter(i => !POTS.test(i.name))) await bot.depositItem(it, -1);
        // Spread the kinds so every trade carries some of each.
        const kinds = sdk.getBankItems().filter(i => POTS.test(i.name));
        for (let round = 0; h.freeSlots() > 2 && kinds.some(k => k.count > 0) && round < 30; round++) {
            for (const k of kinds) {
                if (h.freeSlots() <= 2 || k.count <= 0) continue;
                await bot.withdrawItem(k, 1);
                k.count--;
            }
        }
        await bot.closeBank();
        const carry = sdk.getInventory().filter(i => POTS.test(i.name));
        if (!carry.length) { console.log('no potions left to give'); break; }
        const give = [...new Set(carry.map(i => i.name))].map(name => ({ item: name, amount: carry.filter(i => i.name === name).length }));
        console.log(`trade ${trade + 1}: ${give.map(g => `${g.item} x${g.amount}`).join(', ')}`);
        writeFileSync(GIFT_READY, 'test1 potions\n');
        const res = await bot.serveTrades({ from: /^sam$/i, give, maxTrades: 1, timeout: 60 * 60_000,
            onTrade: t => console.log(`  trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`) });
        rmSync(GIFT_READY, { force: true });
        console.log(`  serveTrades: ${res.success} ${res.reason}`);
        if (!res.success || res.reason !== 'max_trades') break;
    }
    await bot.openBank();
    for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
    await bot.closeBank();
}, { timeout: 12 * 60 * 60_000 });
