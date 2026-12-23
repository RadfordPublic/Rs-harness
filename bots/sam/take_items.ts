import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';
// Accept test1's trade (ITEMS names) at Edgeville bank (test1 requests, sam serves), then bank it.
const MINUTES = Number(process.env.MINUTES ?? 50);
const WANT = (process.env.ITEMS ?? 'rune essence').split(',').map(s => new RegExp(`^${s.split(':')[0]!.trim()}$`, 'i'));
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    for (let i = 0; i < 8 && !(await h.walk({ x: 3094, z: 3491 }, 'Edgeville bank')); i++) await sdk.waitForTicks(3);
    const res = await bot.serveTrades({
        from: /^test1$/i, give: [], accept: () => true, maxTrades: 1, timeout: MINUTES * 60_000,
        until: () => WANT.some(re => h.has(re)),
        onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
    });
    console.log(`serveTrades: ${res.reason} ${res.message}`);
    console.log(`have ${WANT.map(re => `${re.source} ${h.count(re)}`).join(", ")}`);
    if ((await bot.openBank()).success) {
        for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1);
        await sdk.waitForTicks(1);
        console.log(`bank: ${sdk.getBankItems().filter(i => WANT.some(re => re.test(i.name))).map(i => `${i.name} x${i.count}`).join(', ')}`);
        await bot.closeBank();
    }
}, { timeout: (MINUTES + 15) * 60_000 });
