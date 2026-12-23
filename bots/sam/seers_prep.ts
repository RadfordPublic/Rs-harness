import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Kit sam out for samwood's seers.ts (MAX_SAM.md Woodcutting/Fletching): knife, 400 natures, a steel axe from Bob (Lumbridge).
// Run from any bank sam can walk to (BANK=x,z, default Falador east).
const [bx, bz] = (process.env.BANK ?? '3013,3355').split(',').map(Number);

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    for (let i = 0; i < 5 && !(await h.walk({ x: bx, z: bz }, 'bank')); i++);
    if (!(await bot.openBank()).success) throw new Error(`bank at ${h.pos()}`);
    for (const n of [...new Set(sdk.getInventory().map(i => i.name))]) await bot.depositItem(new RegExp(`^${n}$`, 'i'), -1);
    await bot.withdrawItem(/^knife$/i, 1);
    await bot.withdrawItem(/^nature rune$/i, 400);
    await bot.withdrawItem(/^coins$/i, 2000);
    await bot.closeBank();
    if (!sdk.getEquipment().some(e => /staff of fire/i.test(e.name))) throw new Error('not wearing a staff of fire');
    if (!h.has(/^steel axe$/i)) {
        for (let i = 0; i < 5 && !(await h.walk({ x: 3230, z: 3203 }, "bob's axes")); i++);
        if (!(await bot.openShop(/bob/i)).success) throw new Error(`bob's shop at ${h.pos()}`);
        console.log('steel axe:', (await bot.buyFromShop(/^steel axe$/i, 1)).message);
        await bot.closeShop();
    }
    console.log('kit:', sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', '));
    if (!h.has(/^steel axe$/i) || !h.has(/^knife$/i)) throw new Error('kit incomplete');
}, { timeout: 30 * 60_000 });
