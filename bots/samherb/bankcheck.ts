import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    for (const re of [/^rune platelegs$/i, /^rune longsword$/i, /^adamant platebody$/i]) if (sdk.findInventoryItem(re)) await bot.equipItem(re);
    for (let i = 0; i < 6 && !(await bot.walkTo(3094, 3491, 2)).success; i++);
    console.log((await bot.openBank()).message);
    const want = /shield|helm|plate|sword|scimitar|shark|lobster|coins|hide|bones|amulet/i;
    console.log(sdk.getBankItems().filter(i => want.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
    await bot.closeBank();
    console.log('equip:', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 600_000 });
