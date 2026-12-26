import { runScript } from '../../rs-sdk/sdk/runner';
import { PERSONAS } from './personas';
import { shoot } from './shots';

// A bot's portrait: it puts its best gear on (personas.ts `outfit`), says hello and is photographed from four sides, then changes back.
// Stand it at a bank with one free inventory slot and nothing else driving it. AT is an open spot near the bank: indoors the walls hide it. From rs-sdk/, with the viewer on :3000:
//   . bots/shared/busy.sh; AT=3206,3430 DIST=3 PITCH=-200 N=4 bun --env-file=bots/sam/bot.env ../tools/highlights/pose.ts
// Then copy the best one to highlights/cast/<bot>-hello.jpg and build the page again.
const ME = process.env.BOT_USERNAME!, me = PERSONAS[ME];
if (!me) throw new Error(`no persona for ${ME}`);
const AT = process.env.AT?.split(',').map(Number);
const exactly = (name: string) => new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`, 'i');

await runScript(async ({ bot, sdk }) => {
    const names = (items: { name: string }[]) => items.map(i => i.name), wearing = (n: string) => sdk.getEquipment().some(e => exactly(n).test(e.name));
    const ok = async (what: string, r: Promise<{ success: boolean; message?: string }>) => { const { success, message } = await r; if (!success) throw new Error(`${what}: ${message}`); };
    const before = names(sdk.getEquipment()), carried = names(sdk.getInventory()), fetched: string[] = [];
    const { worldX, worldZ } = sdk.getState()!.player!;
    if (carried.length > 27) throw new Error('needs a free inventory slot');
    try {
        for (const item of me.outfit) {
            if (wearing(item)) continue;
            if (!carried.some(c => exactly(item).test(c))) {
                await ok('bank', bot.openBank());
                await ok(`withdraw ${item}`, bot.withdrawItem(exactly(item), /arrow/i.test(item) ? -1 : 1));
                fetched.push(item);
                await ok('close bank', bot.closeBank());
            }
            await ok(`wear ${item}`, bot.equipItem(exactly(item)));
        }
        console.log('wearing:', names(sdk.getEquipment()).join(', '));
        if (AT) await ok('walk outside', bot.walkTo(AT[0]!, AT[1]!, 1));
        console.log((await shoot(ME, { line: me.hello, say: () => sdk.sendSay(me.hello) })).join('\n'));
    } finally {
        if (AT) await bot.walkTo(worldX, worldZ, 1);
        for (const item of before) if (!wearing(item)) await ok(`wear ${item} again`, bot.equipItem(exactly(item))).catch(e => console.log(String(e)));
        const back = fetched.filter(f => !wearing(f));
        if (back.length) {
            await ok('bank', bot.openBank());
            for (const item of back) await ok(`put back ${item}`, bot.depositItem(exactly(item))).catch(e => console.log(String(e)));
            await bot.closeBank();
        }
        console.log('wearing again:', names(sdk.getEquipment()).join(', '));
    }
}, { timeout: 5 * 60_000 });
