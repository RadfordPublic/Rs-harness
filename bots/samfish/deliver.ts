import { rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../sdk/runner';

// Shark delivery: withdraw every banked shark as notes at Catherby, carry them to Edgeville bank,
// split them between the dragon bots (TO, default sam,samherb), walk back. Each bot's green_dragons.ts
// trades at its next Edgeville bank visit while bots/<name>/SHARKS_READY exists.
//   bun --env-file=bots/samfish/bot.env bots/samfish/deliver.ts
const CATHERBY_BANK = { x: 2809, z: 3441 };
const EDGE_BANK = { x: 3094, z: 3491 };
const TO = (process.env.TO ?? 'sam,samherb').split(',').map(s => s.trim());
const ready = (name: string) => join(import.meta.dir, '..', name, 'SHARKS_READY');

await runScript(async ({ bot, sdk }) => {
    const me = () => sdk.getState()!.player;
    const sharks = () => sdk.getInventory().filter(i => /^shark$/i.test(i.name)).reduce((n, i) => n + i.count, 0);
    async function go(t: { x: number; z: number }, label: string) {
        for (let i = 0; i < 8; i++) {
            const r = await bot.walkTo(t.x, t.z, 3, { timeout: 15 * 60_000 });
            if (Math.hypot(me().worldX - t.x, me().worldZ - t.z) <= 4) return;
            console.log(`walk ${label}: ${r.message} now ${me().worldX},${me().worldZ}`);
        }
        throw new Error(`could not reach ${label}`);
    }

    if (!sharks()) {
        await go(CATHERBY_BANK, 'catherby bank');
        if (!(await bot.openBank()).success) throw new Error('bank');
        const it = sdk.getBankItems().find(i => /^shark$/i.test(i.name));
        if (!it) throw new Error('no sharks banked');
        await bot.withdrawItem(it, it.count, { asNote: true });
        await bot.closeBank();
    }
    console.log(`carrying ${sharks()} sharks`);
    await go(EDGE_BANK, 'edgeville bank');
    const each = Math.floor(sharks() / TO.length);
    for (const name of TO) writeFileSync(ready(name), `${new Date().toISOString()} ${each}\n`);
    // The dragon bots only trade between trips, so wait up to 3 hours. Each one deletes its own
    // SHARKS_READY after a successful trade, so nobody gets a second share.
    const res = await bot.serveTrades({
        from: new RegExp(`^(${TO.join('|')})$`, 'i'),
        give: [{ item: 'Shark', amount: each }],
        maxTrades: TO.length,
        timeout: 3 * 60 * 60_000,
        onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
    });
    console.log(`serveTrades: ${res.success} ${res.message ?? ''} | sharks left ${sharks()}`);
    for (const name of TO) rmSync(ready(name), { force: true });
    if (sharks() < TO.length) await go(CATHERBY_BANK, 'catherby bank');
}, { timeout: 5 * 60 * 60_000 });
