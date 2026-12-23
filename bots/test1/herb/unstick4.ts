import { runScript } from '../../../sdk/runner';
import { helpers } from '../../shared/lib';
// Through the members gate (3131/3132, 9917) heading south, then the Edgeville ladder and bank.
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const p = () => sdk.getState()!.player;
    const at = () => `${p().worldX},${p().worldZ}`;
    console.log('to gate:', (await bot.walkTo(3132, 9918, 0)).message, at());
    for (let i = 0; i < 4 && p().worldZ > 9916; i++) {
        const g = (await sdk.scanNearbyLocs(5)).find(l => /gate/i.test(l.name));
        console.log('gate', g?.name, g?.x, g?.z, JSON.stringify(g?.options));
        if (g) await bot.interactLoc(g, 1);
        await sdk.waitForTicks(4);
        if (p().worldZ > 9916) { await sdk.sendWalk(3132, 9915); await sdk.waitForTicks(4); }
        console.log('after gate:', at(), h.messages().slice(-2).join(' / '));
    }
    console.log('to ladder:', (await bot.walkTo(3096, 9868, 1)).message, at());
    await h.climb('up', /ladder/i);
    for (let i = 0; i < 4 && !(await h.walk({ x: 3094, z: 3491 }, 'edgeville bank')); i++);
    console.log('end:', at());
}, { timeout: 8 * 60_000 });
