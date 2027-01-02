import { runScript } from '../../sdk/runner';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { geBuy, geSell, parseItems } from './ge';
import { questing } from './quest';

// Before a few Barrows runs: tops up prayer potions and runes from the exchange, then air runes from Aubury, and arrows from Lowe for a bot without a whip. Prints READY when there is enough for one run, and after it what went wrong. Called by barrows.sh.
// To have a bot list things for the others on its way, put an ITEMS line for ge.ts in bots/<bot>/SELL: done at its next restock, and kept until something was listed.
const AIR = 556, COINS = 995, BANK = { x: 3185, z: 3436 }, AUBURY = { x: 3253, z: 3401 }, LOWE = { x: 3233, z: 3423 }, RUN = { air: 250, potions: 8, blood: 60, arrows: 150 };
const WHIP = 4151, ARROWS = [892, 890, 888, 886, 884, 882];   // as in barrows.ts, best first
await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), banked = (ok: (i: { id: number; name: string }) => boolean) => sdk.getBankItems().filter(ok).reduce((n, i) => n + i.count, 0);
    const wrong: string[] = [], failed = (what: string) => (e: Error) => { wrong.push(`${what}: ${e.message}`); };
    async function stock() {
        await q.go(BANK, 'the bank', 3); const r = await bot.openBank(); if (!r.success) throw new Error(`the bank won't open: ${r.message}`);
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        const have = { air: banked(i => i.id === AIR), potions: banked(i => i.id === 139), blood: banked(i => i.id === 565), arrows: ARROWS.map(a => banked(i => i.id === a)), bow: !banked(i => i.id === WHIP) && !sdk.getEquipment().some(e => e.id === WHIP) }; await bot.closeBank(); return have;
    }
    const SELL = `${import.meta.dir}/../${process.env.BOT_USERNAME}/SELL`;
    await bot.closeInterface();
    if (existsSync(SELL)) { await q.go(BANK, 'the bank', 3); const listed = await geSell(bot, sdk, parseItems(readFileSync(SELL, 'utf8').trim())).catch(failed('selling')); if (listed && Object.keys(listed).length) rmSync(SELL); else wrong.push('nothing listed from SELL'); }
    let have = await stock();
    if (have.potions < 40) await geBuy(bot, sdk, [{ re: /^prayer potion\(3\)$/i, amount: 40 }]).catch(failed('prayer potions'));
    if (have.air < 1500) await geBuy(bot, sdk, [{ re: /^air rune$/i, amount: 6000 }]).catch(failed('air runes'));
    if (have.blood < 250) await geBuy(bot, sdk, [{ re: /^blood rune$/i, amount: 500 }]).catch(failed('blood runes'));
    have = await stock();
    if (have.air < 1000) {
        await q.pack(BANK, [[COINS, 30000]]);
        for (let n = 50; n <= 1500; n += 50) { const had = q.slot(AIR)?.count ?? 0; await q.buy(AIR, n, AUBURY, /^aubury$/i, /^air rune$/i).catch(() => {}); if ((q.slot(AIR)?.count ?? 0) === had) break; }
        have = await stock();
    }
    if (have.bow && have.arrows.slice(0, 4).reduce((n, a) => n + a, 0) < 750) {   // steel or better, for three runs
        await q.pack(BANK, [], [[COINS, 150000]]);
        for (const [id, name] of [[890, /^adamant arrow$/i], [888, /^mithril arrow$/i]] as const) await q.buy(id, 400, LOWE, /^lowe$/i, name).catch(failed('arrows'));
        have = await stock();
    }
    const ready = have.air >= RUN.air && have.potions >= RUN.potions && have.blood >= RUN.blood && (!have.bow || Math.max(...have.arrows) >= RUN.arrows);
    console.log([`${ready ? 'READY' : 'SHORT'}: ${have.air} air runes, ${have.potions} prayer potions, ${have.blood} blood runes${have.bow ? `, arrows ${have.arrows.join('/')}` : ''}`, ...wrong].join(' | '));
}, { timeout: 12 * 60_000 });
