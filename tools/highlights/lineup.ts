import { existsSync } from 'fs';
import { runScript } from '../../rs-sdk/sdk/runner';
import { helpers } from '../../rs-sdk/bots/shared/lib';

// The team photo: one bot stands at AT facing south until DONE exists. Run it for each bot, one tile apart, then photograph the one in the middle with shots.ts.
//   . bots/shared/busy.sh; AT=3211,3424 DONE=<file> bun --env-file=bots/sam/bot.env ../tools/highlights/lineup.ts
const [x, z] = process.env.AT!.split(',').map(Number) as [number, number], DONE = process.env.DONE!;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!, there = () => me().worldX === x && me().worldZ === z;
    if (me().worldZ > 9800) { await h.walk({ x: 3097, z: 9868 }, 'the ladder', 2); await h.climb('up', /ladder/i); }   // Edgeville Dungeon
    for (let i = 0; i < 4 && !(await h.walk({ x, z: z + 2 }, 'behind the spot', 1)); i++);
    for (let i = 0; i < 5 && !(there() && i); i++) {   // a step south at the end, to face the camera
        await bot.walkTo(x, z + 1, 0); await sdk.sendWalk(x, z);
        await sdk.waitForCondition(there, 4000).catch(() => {});
    }
    console.log(there() ? 'in place' : `off the spot at ${h.pos()}`);
    for (let i = 0; i < 2400 && !existsSync(DONE); i++) await sdk.waitForTicks(1);
}, { timeout: 20 * 60_000 });
