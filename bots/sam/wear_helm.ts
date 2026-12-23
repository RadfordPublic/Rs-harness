import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    await bot.openBank();
    console.log('withdraw:', (await bot.withdrawItem(/^rune full helm$/i, 1)).message);
    await bot.closeBank();
    await bot.dismissBlockingUI();
    const r = await bot.equipItem(/^rune full helm$/i);
    console.log('equip:', r.success, r.message);
    await bot.openBank();
    if (sdk.findInventoryItem(/^adamant full helm$/i)) await bot.depositItem(/^adamant full helm$/i, -1);
    await bot.closeBank();
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 2 * 60_000 });
