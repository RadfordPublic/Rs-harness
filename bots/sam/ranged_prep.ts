import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';
// Bank everything at Edgeville, take GP coins for Lowe's arrows (train.ts buys them from the inventory).
const GP = Number(process.env.GP ?? 20_000);
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    for (let i = 0; i < 4 && !(await h.walk({ x: 3094, z: 3491 }, 'Edgeville bank')); i++);
    if (!(await bot.openBank()).success) throw new Error('bank');
    for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1);
    for (const e of sdk.getEquipment().filter(e => /bow|arrow|staff|sword|scimitar|shield|defender/i.test(e.name))) console.log('worn:', e.name);
    const gp = sdk.getBankItems().find(i => /^coins$/i.test(i.name));
    if (!gp || gp.count < GP) throw new Error(`only ${gp?.count ?? 0} gp`);
    await bot.withdrawItem(gp, GP);
    await sdk.waitForTicks(2);
    console.log(`carrying ${h.count(/^coins$/i)} gp; bank food: ${sdk.getBankItems().filter(i => /lobster|shark|swordfish|tuna/i.test(i.name)).map(i => `${i.name} x${i.count}`).join(', ')}`);
    await bot.closeBank();
}, { timeout: 15 * 60_000 });
