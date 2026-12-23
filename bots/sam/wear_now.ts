import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    for (const re of [/^rune platebody$/i, /^rune platelegs$/i]) if (sdk.findInventoryItem(re)) console.log(re.source, (await bot.equipItem(re)).success);
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 60_000 });
