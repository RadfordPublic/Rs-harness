import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    for (const re of [/^rune longsword$/i, /^adamant platebody$/i]) { const it = sdk.findInventoryItem(re); if (it) await bot.equipItem(it); }
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 60_000 });
