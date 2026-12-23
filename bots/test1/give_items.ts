import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Hand sam banked items (noted) at Edgeville bank. ITEMS="irit leaf:420,guam leaf:30,vial of water:420"
const EDGE_BANK = { x: 3094, z: 3491 };
const ITEMS = (process.env.ITEMS ?? '').split(',').filter(Boolean).map(s => { const [name, n] = s.split(':'); return { name: name!.trim(), n: Number(n) }; });

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const p = () => sdk.getState()!.player;
    // druid_herbs can leave test1 in the dungeon's wilderness half: out through the members gate, up the ladder.
    if (p().worldZ > 9916) {
        await bot.walkTo(3132, 9918, 0);
        for (let i = 0; i < 4 && p().worldZ > 9916; i++) {
            const g = (await sdk.scanNearbyLocs(5)).find(l => /gate/i.test(l.name));
            if (g) await bot.interactLoc(g, 1);
            await sdk.waitForTicks(4);
            if (p().worldZ > 9916) { await sdk.sendWalk(3132, 9915); await sdk.waitForTicks(4); }
        }
    }
    if (p().worldZ > 6400) { await bot.walkTo(3096, 9868, 1); await h.climb('up', /ladder/i); }
    for (let i = 0; i < 4 && !(await h.walk(EDGE_BANK, 'Edgeville bank')); i++);
    if (!(await bot.openBank()).success) throw new Error('bank');
    for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1);
    await sdk.waitForTicks(1);
    const give: { item: string; amount: number }[] = [];
    for (const it of ITEMS) {
        const b = sdk.getBankItems().find(i => i.name.toLowerCase() === it.name.toLowerCase());
        const n = Math.min(it.n, b?.count ?? 0);
        console.log(`bank: ${it.name} ${b?.count ?? 0}, giving ${n}`);
        if (!b || !n) continue;
        await bot.withdrawItem(b, n, { asNote: true });
        await sdk.waitForTicks(1);
        give.push({ item: b.name, amount: n });
    }
    await bot.closeBank();
    if (!give.length) throw new Error('nothing to give');
    const carrying = () => give.some(g => h.has(new RegExp(`^${g.item}$`, 'i')));
    console.log(`carrying ${give.map(g => `${g.item} x${g.amount}`).join(', ')}, waiting for sam`);
    for (let i = 0; i < 40 && carrying(); i++) {
        if (!sdk.findNearbyPlayer(/^sam$/i)) { await sdk.waitForTicks(15); continue; }
        const r = await bot.trade('sam', { give, want: [], requestTimeout: 30_000, timeout: 60_000, retryOnBusy: true });
        console.log(`trade: ${r.success} ${r.message ?? ''}`);
        await sdk.waitForTicks(3);
    }
    console.log(carrying() ? 'gave up, banking the rest' : 'given');
    if ((await bot.openBank()).success) { for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1); await bot.closeBank(); }
}, { timeout: 70 * 60_000 });
