import { runScript } from '../../sdk/runner';
// Debug: what potions sam's Edgeville bank holds, and whether an antipoison withdraw works.
await runScript(async ({ bot, sdk }) => {
    await bot.walkTo(3092, 3490, 2);
    await bot.openBank();
    console.log('bank:', sdk.getBankItems().filter(i => /poison|attack|potion/i.test(i.name)).map(i => `${i.name} x${i.count} id${i.id}`).join(', '));
    const re = /^antipoison\(3\)$/i;
    console.log('has:', sdk.getBankItems().some(i => re.test(i.name)));
    const r = await bot.withdrawItem(re, 2).catch(e => String(e));
    console.log('withdraw:', JSON.stringify(r));
    console.log('inv:', sdk.getInventory().map(i => i.name).join(', '));
}, { timeout: 4 * 60_000 });
