import { existsSync, writeFileSync } from 'fs';
import { runScript } from '../../rs-sdk/sdk/runner';
import { helpers } from '../../rs-sdk/bots/shared/lib';
import { inOutfit } from './outfit';
import { PERSONAS } from './personas';
import { shoot } from './shots';

// The team photo on top of Lumbridge Castle, then everyone's portrait up there. Run it for each bot, with nothing else driving them: it banks its pack
// at Varrock west, puts its best gear on (personas.ts `outfit`) and stands at AT facing west until the file DONE exists. Photograph the one in the middle
// with shots.ts (YAW=512) and make DONE. Then they pose one at a time, each after PREV, change back and end at the bank. From rs-sdk/:
//   . bots/shared/busy.sh; AT=3208,3219 DONE=<file> PREV=samherb DIST=3 PITCH=-200 YAW=512 TURN=100 bun --env-file=bots/sam/bot.env ../tools/highlights/lineup.ts
const BANK = { x: 3185, z: 3436 }, STAIRS = { x: 3206, z: 3209 }, PORTRAIT = [3206, 3226] as const;
const ME = process.env.BOT_USERNAME!, me = PERSONAS[ME]!, { DONE, PREV } = process.env as Record<string, string>;
const [x, z] = process.env.AT!.split(',').map(Number) as [number, number];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), at = () => sdk.getState()!.player!;
    async function go(t: { x: number; z: number }, what: string, d: number) {
        const there = () => Math.max(Math.abs(at().worldX - t.x), Math.abs(at().worldZ - t.z)) <= d;
        for (let i = 0; i < 12 && !there(); i++) await h.walk(t, what, d);
        if (!there()) throw new Error(`could not reach ${what} from ${h.pos()}`);
    }
    async function floor(level: number) {
        for (let i = 0; i < 8 && at().level !== level; i++) await h.climb(at().level < level ? 'up' : 'down', /staircase/i);
        if (at().level !== level) throw new Error(`still at ${h.pos()}`);
    }
    async function stand(x: number, z: number) {
        const there = () => at().worldX === x && at().worldZ === z;
        for (let i = 0; i < 5 && !(there() && i); i++) {   // a step west at the end, to face the camera
            await bot.walkTo(x + 1, z, 0); await sdk.sendWalk(x, z);
            await sdk.waitForCondition(there, 4000).catch(() => {});
        }
        console.log(there() ? `in place ${h.pos()}` : `off the spot at ${h.pos()}`);
    }
    // The journal click keeps it from being logged out for standing still.
    async function until(file: string) { for (let i = 1; i < 3000 && !existsSync(file); i++) { await sdk.waitForTicks(1); if (i % 100 === 0) await bot.closeInterface(); } }

    await bot.closeInterface();
    if (at().worldZ > 9800 && at().worldX > 3080) { await go({ x: 3097, z: 9868 }, 'the ladder', 2); await h.climb('up', /ladder/i); }   // Edgeville Dungeon
    await go(BANK, 'Varrock west bank', 4);
    if (!(await bot.openBank()).success) throw new Error("the bank won't open");
    for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
    await bot.closeBank();
    await inOutfit(bot, sdk, me.outfit, async () => {
        try {
            await go(STAIRS, 'the castle stairs', 1); await floor(2); await stand(x, z);
            await until(DONE!);
            if (PREV) await until(`${DONE}-${PREV}`);
            await stand(...PORTRAIT);
            console.log((await shoot(ME, { line: me.hello, say: () => sdk.sendSay(me.hello) })).join('\n'));
        } finally {
            writeFileSync(`${DONE}-${ME}`, '');
            if (at().level) { await bot.walkTo(STAIRS.x, STAIRS.z, 1); await floor(0); }
            await go(BANK, 'Varrock west bank', 4);
        }
    });
    console.log('done');
}, { timeout: 60 * 60_000 });
