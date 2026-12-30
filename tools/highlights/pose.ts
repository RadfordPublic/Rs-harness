import { runScript } from '../../rs-sdk/sdk/runner';
import { inOutfit, ok } from './outfit';
import { PERSONAS } from './personas';
import { shoot } from './shots';

// A bot's portrait: it puts its best gear on (personas.ts `outfit`), says hello and is photographed from four sides, then changes back.
// Stand it at a bank with one free inventory slot and nothing else driving it. AT is an open spot near the bank: indoors the walls hide it. From rs-sdk/, with the viewer on :3000:
//   . bots/shared/busy.sh; AT=3206,3430 DIST=3 PITCH=-200 N=4 bun --env-file=bots/sam/bot.env ../tools/highlights/pose.ts
// Then copy the best one to highlights/cast/<bot>-hello.jpg and build the page again. For everyone at once, see lineup.ts.
const ME = process.env.BOT_USERNAME!, me = PERSONAS[ME];
if (!me) throw new Error(`no persona for ${ME}`);
const AT = process.env.AT?.split(',').map(Number);

await runScript(async ({ bot, sdk }) => {
    const { worldX, worldZ } = sdk.getState()!.player!;
    await inOutfit(bot, sdk, me.outfit, async () => {
        try {
            if (AT) await ok('walk outside', bot.walkTo(AT[0]!, AT[1]!, 1));
            console.log((await shoot(ME, { line: me.hello, say: () => sdk.sendSay(me.hello) })).join('\n'));
        } finally { if (AT) await bot.walkTo(worldX, worldZ, 1); }
    });
}, { timeout: 5 * 60_000 });
