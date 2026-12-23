import { runScript } from '../../sdk/runner';
// After a death near Edgeville: look for dropped gear by the bank, pick up what's there, list bank gear.
await runScript(async ({ bot, sdk }) => {
    await bot.walkTo(3092, 3490, 2);
    const ground = sdk.getState()!.groundItems ?? [];
    console.log('ground:', ground.map((g: any) => `${g.name}@${g.x},${g.z}`).join(', ') || 'none');
    for (const g of ground.filter((g: any) => /shield|helm|shark|potion|antipoison/i.test(g.name))) await bot.pickupItem(g);
    await bot.openBank();
    const want = /(dragonfire|anti-dragon) shield|full helm|dragon longsword|rune plate|shark|prayer potion|antipoison|super attack/i;
    console.log('bank:', sdk.getBankItems().filter(i => want.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
    console.log('inv:', sdk.getInventory().map(i => i.name).join(', '));
}, { timeout: 8 * 60_000 });
