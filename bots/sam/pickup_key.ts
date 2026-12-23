import { runScript } from '../../sdk/runner';
import { helpers } from './lib';
// One-off: ask Velrak again for the dusty key (inside his cell, with a free slot).
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    if (h.freeSlots() === 0) await bot.eatFood(/^shark$/i);
    await h.talk(/^velrak/i, [/explore/i, /yes please/i]);
    console.log('has key:', h.has(/^dusty key$/i), h.pos());
}, { timeout: 2 * 60_000 });
