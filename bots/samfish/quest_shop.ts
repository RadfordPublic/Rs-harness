import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Runes, a tinderbox and the like for the quests ahead, bought in Varrock and banked.
await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), varrock = { x: 3253, z: 3420 };
    if (!q.near(varrock, 60)) { if (!q.held(554) || !q.held(563)) await q.pack({ x: 2655, z: 3283 }, [[563, 2], [556, 6], [554, 2]]); await q.tele('varrock'); }
    await q.pack(varrock, [[995, 12_000]]);
    for (const [id, n, name] of [[555, 100, /^water rune$/i], [557, 40, /^earth rune$/i], [554, 100, /^fire rune$/i], [556, 200, /^air rune$/i]] as const) await q.buy(id, n, { x: 3253, z: 3402 }, /^aubury$/i, name);
    await q.buy(590, 2, { x: 3217, z: 3415 }, /shop (keeper|assistant)/i, /^tinderbox$/i);
    await q.pack(varrock, []);
    console.log('stocked up');
}, { timeout: 15 * 60_000 });
