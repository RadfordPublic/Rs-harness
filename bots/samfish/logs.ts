import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Eight ordinary logs for Monk's Friend and Tree Gnome Village, from the trees by Draynor's bank.
await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), bank = { x: 3093, z: 3243 }, logs = () => sdk.getInventory().filter(i => i.id === 1511).length;
    await q.pack(bank, [[1351, 1]]);
    for (let i = 0; i < 40 && logs() < 8; i++) { if (!q.near({ x: 3100, z: 3246 }, 12)) await q.go({ x: 3100, z: 3246 }, 'the trees', 3); const r = await bot.chopTree(); if (!r.success) await sdk.waitForTicks(5); }
    if (logs() < 8) throw new Error(`only ${logs()} logs: ${q.last()}`);
    await q.pack(bank, []);
    console.log('logs banked');
}, { timeout: 10 * 60_000 });
