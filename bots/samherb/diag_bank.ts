// Lists samherb's armour in the bank (Edgeville).
import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    const o = await bot.openBank();
    if (!o.success) { console.log('no bank: ' + o.message); return; }
    await sdk.waitForTicks(2);
    const items = (sdk.getState() as any).bank?.items ?? [];
    console.log('bank: ' + items.filter((i: any) => /shield|plate|helm|body|legs/i.test(i.name)).map((i: any) => `${i.name} x${i.count}`).join(', '));
    console.log('inv: ' + sdk.getInventory().map(i => i.name).join(', '));
    await bot.closeBank();
});
