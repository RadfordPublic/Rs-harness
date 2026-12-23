import { runScript } from '../../../sdk/runner';
import { helpers } from '../lib';
// test1 stranded in the north (wilderness) half of Edgeville dungeon: out by the ladder at (3088, 9971), then Edgeville bank.
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const p = () => sdk.getState()!.player;
    if (p().worldZ > 6400) {
        console.log('to ladder:', (await bot.walkTo(3088, 9970, 2)).message);
        await h.climb('up', /ladder/i);
    }
    console.log('now', p().worldX, p().worldZ);
    for (let i = 0; i < 4 && !(await h.walk({ x: 3094, z: 3491 }, 'edgeville bank')); i++);
}, { timeout: 10 * 60_000 });
