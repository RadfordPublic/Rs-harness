import { runScript } from '../../sdk/runner';
import { helpers } from './lib';
// One-off: does the Taverley Guthix altar recharge prayer?
await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    if (sdk.getState()!.player.worldZ > 6000) { await h.walk({ x: 2884, z: 9797 }, 'ladder', 2); await h.climb('up', /ladder/i); }
    await h.walk({ x: 2925, z: 3481 }, 'taverley altar', 2);
    const altar = (await sdk.scanNearbyLocs(6)).find(l => /altar/i.test(l.name));
    console.log('altar:', altar?.name, altar?.x, altar?.z, altar?.optionsWithIndex.map(o => o.text));
    const pr = () => sdk.getSkill('Prayer')!;
    console.log('prayer before', pr().level);
    if (altar) await bot.interactLoc(altar, /pray/i);
    await sdk.waitForCondition(() => pr().level >= pr().baseLevel, 10_000).catch(() => {});
    console.log('prayer after', pr().level, '|', h.messages().slice(-2).join(' | '));
}, { timeout: 4 * 60_000 });
