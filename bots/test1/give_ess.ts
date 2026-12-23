import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Hand sam all banked rune essence (noted) and the body talisman at Edgeville bank, for sam's Runecraft phase.
const EDGE_BANK = { x: 3094, z: 3491 };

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
    const ess = sdk.getBankItems().find(i => /^rune essence$/i.test(i.name));
    const tal = sdk.getBankItems().find(i => /^body talisman$/i.test(i.name));
    console.log(`bank: ${ess?.count ?? 0} essence, body talisman ${tal ? 'yes' : 'no'}`);
    if (!ess) throw new Error('no essence');
    await bot.withdrawItem(ess, ess.count, { asNote: true });
    if (tal) await bot.withdrawItem(tal, 1, { asNote: false });
    await sdk.waitForTicks(2);
    const n = h.count(/^rune essence$/i);
    await bot.closeBank();
    const give = [{ item: 'Rune essence', amount: n }, ...(tal ? [{ item: 'Body talisman', amount: 1 }] : [])];
    console.log(`carrying ${n} noted essence, waiting for sam`);
    for (let i = 0; i < 40 && h.has(/^rune essence$/i); i++) {
        if (!sdk.findNearbyPlayer(/^sam$/i)) { await sdk.waitForTicks(15); continue; }
        const r = await bot.trade('sam', { give, want: [], requestTimeout: 30_000, timeout: 60_000, retryOnBusy: true });
        console.log(`trade: ${r.success} ${r.message ?? ''}`);
        await sdk.waitForTicks(3);
    }
    console.log(`left ${h.count(/^rune essence$/i)} essence`);
    if ((await bot.openBank()).success) { for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1); await bot.closeBank(); }
}, { timeout: 70 * 60_000 });
