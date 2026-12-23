import { existsSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../sdk/runner';

// Gives sam banked items by trade at Edgeville bank. sam's green_dragons.ts trades at its next
// bank visit while bots/sam/GIFT_READY exists.
//   ITEMS='uncut diamond' bun --env-file=bots/samherb/bot.env bots/samherb/give.ts
const ITEMS = (process.env.ITEMS ?? 'uncut diamond').split(',').map(s => s.trim());
const EDGE_BANK = { x: 3094, z: 3491 };
const READY = join(import.meta.dir, '..', 'sam', 'GIFT_READY');

await runScript(async ({ bot, sdk }) => {
    const me = () => sdk.getState()!.player;
    const inv = (name: string) => sdk.getInventory().filter(i => i.name.toLowerCase() === name.toLowerCase()).reduce((n, i) => n + i.count, 0);
    for (let i = 0; i < 8 && Math.hypot(me().worldX - EDGE_BANK.x, me().worldZ - EDGE_BANK.z) > 4; i++)
        await bot.walkTo(EDGE_BANK.x, EDGE_BANK.z, 3, { timeout: 15 * 60_000 });
    if (!(await bot.openBank()).success) throw new Error('bank');
    const give: { item: string; amount: number }[] = [];
    for (const name of ITEMS) {
        const it = sdk.getBankItems().find(b => b.name.toLowerCase() === name.toLowerCase());
        if (it) await bot.withdrawItem(it, it.count, { asNote: it.count > 1 });
    }
    await bot.closeBank();
    for (const name of ITEMS) if (inv(name)) give.push({ item: sdk.getInventory().find(i => i.name.toLowerCase() === name.toLowerCase())!.name, amount: inv(name) });
    if (!give.length) throw new Error(`nothing to give: ${ITEMS.join(', ')}`);
    console.log(`giving ${JSON.stringify(give)}`);
    writeFileSync(READY, `samherb ${new Date().toISOString()} ${JSON.stringify(give)}\n`);
    // sam only trades between dragon trips, so wait up to 3 hours.
    const res = await bot.serveTrades({
        from: /^sam$/i, give, maxTrades: 1, timeout: 3 * 60 * 60_000,
        onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
    });
    console.log(`serveTrades: ${res.success} ${res.message ?? ''}`);
    if (existsSync(READY) && give.every(g => !inv(g.item))) rmSync(READY, { force: true });
}, { timeout: 4 * 60 * 60_000 });
