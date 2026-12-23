import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    const r = await bot.walkTo(3092, 3244, 2); console.log('walk', r.message);
    if (!(await bot.openBank()).success) { console.log('no bank'); return; }
    const want = /shield|helm|prayer|restore|coins|shark|dragon|key|potion|hide|leather/i;
    console.log(sdk.getBankItems().filter(i => want.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
    await bot.closeBank();
}, { timeout: 5 * 60_000 });
