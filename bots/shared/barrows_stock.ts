import { runScript } from '../../sdk/runner';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { geBuy, geSell, parseItems } from './ge';
import { questing } from './quest';

// Before a few Barrows runs: tops up prayer potions and air runes from the exchange, then air runes from Aubury. Prints READY when there is enough for one run. Called by barrows.sh.
// To have a bot list things for the others on its way, put an ITEMS line for ge.ts in bots/<bot>/SELL: done once, at its next restock.
const AIR = 556, COINS = 995, BANK = { x: 3185, z: 3436 }, AUBURY = { x: 3253, z: 3401 }, RUN = { air: 250, potions: 8, blood: 60 };
await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), banked = (ok: (i: { id: number; name: string }) => boolean) => sdk.getBankItems().filter(ok).reduce((n, i) => n + i.count, 0);
    async function stock() {
        await q.go(BANK, 'the bank', 3); const r = await bot.openBank(); if (!r.success) throw new Error(`the bank won't open: ${r.message}`);
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        const have = { air: banked(i => i.id === AIR), potions: banked(i => i.id === 139), blood: banked(i => i.id === 565) }; await bot.closeBank(); return have;
    }
    const SELL = `${import.meta.dir}/../${process.env.BOT_USERNAME}/SELL`;
    await bot.closeInterface();
    if (existsSync(SELL)) { const items = parseItems(readFileSync(SELL, 'utf8').trim()); rmSync(SELL); await q.go(BANK, 'the bank', 3); await geSell(bot, sdk, items).catch(e => console.log(`selling: ${e.message}`)); }
    let have = await stock();
    if (have.potions < 40) await geBuy(bot, sdk, [{ re: /^prayer potion\(3\)$/i, amount: 40 }]).catch(e => console.log(`exchange: ${e.message}`));
    if (have.air < 1500) await geBuy(bot, sdk, [{ re: /^air rune$/i, amount: 6000 }]).catch(e => console.log(`exchange: ${e.message}`));
    if (have.blood < 250) await geBuy(bot, sdk, [{ re: /^blood rune$/i, amount: 500 }]).catch(e => console.log(`exchange: ${e.message}`));
    have = await stock();
    if (have.air < 1000) {
        await q.pack(BANK, [[COINS, 30000]]);
        for (let n = 50; n <= 1500; n += 50) { const had = q.slot(AIR)?.count ?? 0; await q.buy(AIR, n, AUBURY, /^aubury$/i, /^air rune$/i).catch(() => {}); if ((q.slot(AIR)?.count ?? 0) === had) break; }
        have = await stock();
    }
    console.log(`${have.air >= RUN.air && have.potions >= RUN.potions && have.blood >= RUN.blood ? 'READY' : 'SHORT'}: ${have.air} air runes, ${have.potions} prayer potions, ${have.blood} blood runes`);
}, { timeout: 12 * 60_000 });
