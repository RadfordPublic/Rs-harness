import { runScript } from '../../sdk/runner';
import { plain, questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';
import type { Pt } from '../shared/lib';

// Alfred Grimhand's Barcrawl: a card, ten bars, and the Barbarian Outpost lets him in for good (Scorpion Catcher and Horror from the Deep need that).
// Stopped halfway, run it again: the card says which bars have signed.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/bar_crawl.ts
const CARD = 455, GUARD = 384, GNOME = { gate: 190, door: 1967, ladder: 1747, ladderMid: 1748 };
const RUNES: [number, number][] = [[563, 8], [556, 40], [554, 6], [555, 3], [557, 3]];
/** The bars in walking order: [bartender, where to stand, how he gets near]. */
export const BARS: Record<string, [number, Pt, 'walk' | 'gnome' | 'falador' | 'karamja' | 'varrock']> = {
    'Forester\'s Arms': [737, { x: 2691, z: 3494 }, 'walk'], 'Flying Horse': [738, { x: 2574, z: 3320 }, 'walk'], 'Dragon Inn': [739, { x: 2555, z: 3079 }, 'walk'], 'Blurberry\'s': [848, { x: 2481, z: 3488 }, 'gnome'],
    'Rising Sun': [736, { x: 2957, z: 3371 }, 'falador'], 'Rusty Anchor': [734, { x: 3046, z: 3257 }, 'walk'], 'Karamja Spirits': [568, { x: 2926, z: 3144 }, 'karamja'], 'Dead Man\'s Chest': [735, { x: 2796, z: 3156 }, 'walk'],
    'Blue Moon': [733, { x: 3225, z: 3400 }, 'varrock'], 'Jolly Boar': [731, { x: 3276, z: 3488 }, 'walk'],
};
/** Whether the card, as it reads when opened, has this bar's signature. Its spelling differs: "BlueMoon Inn", "Foresters Arms". */
export const signed = (card: string, bar: string) => { const bare = (t: string) => t.replace(/[^a-z]/gi, '').toLowerCase(); return new RegExp(`${bare(bar)}(inn|bar)?completed`).test(bare(card)); };

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held } = q, SEERS = { x: 2726, z: 3491 }, GATE = { x: 2543, z: 3570 };
    const guard = async () => { await q.go(GATE, 'the outpost', 3); return q.talk(GUARD, 'the guard', [/come through this gate/i, /in fact a barbarian/i]); };

    async function toBar(how: string) {
        if (how === 'falador' || how === 'varrock') await q.tele(how);
        if (how === 'karamja') { await q.go(DOCKS.sarim, 'the ship', 3); await sail(bot, sdk, DOCKS.sarim); }
        if (how === 'gnome') {
            await q.go({ x: 2461, z: 3380 }, 'the gnome gate', 2); await q.use(GNOME.gate, 'the gnome gate', () => me().worldZ >= 3385, [/OK then/i]);
            await q.go({ x: 2465, z: 3490 }, 'the tree', 1); await q.use(GNOME.door, 'the tree door', () => me().worldZ >= 3493); await q.use(GNOME.ladder, 'the ladder', () => me().level === 1);
        }
    }
    if (process.env.STEP !== 'go') return;
    if (!q.near(SEERS, 60)) await q.tele('camelot');
    await q.pack(SEERS, [...RUNES, [995, 1000]], [CARD]);
    if (!held(CARD)) {
        await guard();
        if (!held(CARD)) {   // the crawl was done before
            await q.go(GATE, 'the outpost', 1); console.log(`no card: ${q.last()}`); return;
        }
    }
    await sdk.sendUseItem(q.slot(CARD)!.slot, 1); await sdk.waitForTicks(3);
    const card = plain(((sdk.getState()!.interface as { debugInfo?: string[] }).debugInfo ?? []).map(l => l.match(/text="(.*)"$/)?.[1] ?? '').join(' '));
    await bot.closeInterface(); await sdk.waitForTicks(1);
    for (const [name, [id, at, how]] of Object.entries(BARS)) {
        if (signed(card, name)) continue;
        await toBar(how); await q.go(at, name, 3);
        await sdk.waitForCondition(() => sdk.getNearbyNpcs().some(n => n.id === id), 15_000).catch(() => {});
        for (let i = 0, coins = q.slot(995)!.count; i < 4 && q.slot(995)?.count === coins; i++) {
            const n = sdk.getNearbyNpcs().find(n => n.id === id);
            if (!n) throw new Error(`no bartender at ${name}`);
            await sdk.sendUseItemOnNpc(q.slot(CARD)!.slot, n.index);
            if (await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).then(() => true, () => false)) await q.listen(() => q.slot(995)?.count !== coins, [/Alfred Grimhand's Barcrawl/i]);
            else if (/nothing interesting/i.test(q.last())) break;
        }
        await q.listen(() => false); await sdk.waitForTicks(4);   // the drinks keep hitting him for a moment
        console.log(`${name}: ${q.last()} | hp ${me().hp}, ${q.slot(995)?.count} coins`);
    }
    await q.tele('camelot'); await guard();
    if (held(CARD)) throw new Error(`the guard wants more: ${q.last()}`);
    console.log('next: done');
}, { timeout: 90 * 60_000 });
