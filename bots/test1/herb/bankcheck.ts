import { runScript } from '../../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    const p = sdk.getState()!.player;
    console.log(`pos ${p.worldX},${p.worldZ} | inv ${sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', ')}`);
    await bot.walkTo(2946, 3368, 2);
    console.log((await bot.openBank()).message);
    const want = /ranarr|irit|kwuarm|lantadyme|cadantine|dwarf|torstol|snape|newt|limpwurt|unicorn|vial|potion|pestle|scale|coins|grimy|guam|marrentill|tarromin|harralander|toadflax|avantoe|snapdragon|herb/i;
    console.log(sdk.getBankItems().filter(i => want.test(i.name)).map(i => `${i.name} x${i.count}`).join('\n'));
    await bot.closeBank();
}, { timeout: 180_000 });
