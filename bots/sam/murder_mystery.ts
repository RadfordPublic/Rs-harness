import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import type { Pt } from '../shared/lib';

// Murder Mystery, start to finish. The killer is one of six at random: the thread on the window narrows it to two, finger prints to one.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/murder_mystery.ts
const JOURNAL = 7370;
const ITEM = { coins: 995, shark: 385, pot: 1931, flour: 1933, paper: 1811, dagger: 1813, dustedDagger: 1814, match: 1815, unknown: 1822 };
const NPC = { guard: 812, salesman: 820 };
const LOC = { window: 2666, flour: 2662, sacks: 2663, up: 1747, down: 1746 };
const AT = {
    bank: { x: 2724, z: 3493 }, arhein: { x: 2803, z: 3430 }, guard: { x: 2741, z: 3561 }, window: { x: 2747, z: 3578 }, dagger: { x: 2746, z: 3578 }, flour: { x: 2735, z: 3581 }, sacks: { x: 2731, z: 3581 },
    ladder: { x: 2737, z: 3581 }, salesman: { x: 2695, z: 3494 },
};
type Suspect = { name: string; npc: number; at: Pt; level: number; barrel: number; barrelAt: Pt; barrelLevel: number; silver: number; dusted: number; print: number; excuse: number; excuseAt: Pt; excuseLevel: number };
const suspect = (i: number, name: string, at: [number, number, number], barrelAt: [number, number, number], excuse: number, excuseAt: [number, number, number]): Suspect => ({
    name, npc: 814 + i, at: { x: at[0], z: at[1] }, level: at[2], barrel: 2656 + i, barrelAt: { x: barrelAt[0], z: barrelAt[1] }, barrelLevel: barrelAt[2],
    silver: 1796 + 2 * i, dusted: 1797 + 2 * i, print: 1816 + i, excuse, excuseAt: { x: excuseAt[0], z: excuseAt[1] }, excuseLevel: excuseAt[2],
});
export const SUSPECTS = [
    suspect(0, 'Anna', [2734, 3574, 0], [2734, 3575, 0], 2650, [2729, 3572, 0]),
    suspect(1, 'Bob', [2748, 3558, 0], [2734, 3578, 0], 2651, [2729, 3559, 0]),
    suspect(2, 'Carol', [2735, 3580, 1], [2734, 3581, 1], 2652, [2736, 3572, 0]),
    suspect(3, 'David', [2739, 3580, 0], [2734, 3578, 1], 2653, [2740, 3575, 1]),
    suspect(4, 'Elizabeth', [2745, 3581, 1], [2747, 3580, 1], 2654, [2746, 3563, 0]),
    suspect(5, 'Frank', [2742, 3576, 0], [2747, 3578, 1], 2655, [2746, 3572, 0]),
];
/** Thread item -> the two who wear that colour. */
export const THREADS: Record<number, string[]> = { 1808: ['Bob', 'Carol'], 1809: ['Anna', 'David'], 1810: ['Elizabeth', 'Frank'] };

export type Step = 'start' | 'prints' | 'poison' | 'guard';
export function next(journal: string, matched: boolean): Step | 'done' {
    if (/QUEST COMPLETE/.test(journal)) return 'done';
    if (/I can start this quest/i.test(journal)) return 'start';
    if (/indisputable evidence/i.test(journal)) return 'guard';
    if (/Lord Sinclair/i.test(journal)) return matched ? 'poison' : 'prints';
    throw new Error(`the journal says something new: ${journal.slice(0, 500)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, go, use, talk, listen, mix } = q;
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).length;
    async function visit(t: Pt, level: number, what: string, d = 2) {
        if (me().level !== level) { await go(AT.ladder, 'the ladder', 1); await use(level ? LOC.up : LOC.down, 'the ladder', () => me().level === level); }
        await go(t, what, d);
    }
    const suspects = () => { const t = Object.keys(THREADS).find(id => held(Number(id))); return SUSPECTS.filter(s => t && THREADS[Number(t)]!.includes(s.name)); };
    async function thread() {
        if (suspects().length) return;
        await visit(AT.window, 0, 'the study window', 1); await use(LOC.window, 'the study window', () => suspects().length > 0, [], undefined, 2);
        console.log(`the thread points at ${suspects().map(s => s.name).join(' or ')}`);
    }
    /** Flour on it, fly paper on the flour, and there is a finger print. */
    async function fingerprint(item: number, dusted: number, print: number) {
        if (held(print)) return;
        if (!held(dusted)) {
            if (!held(ITEM.flour)) { await visit(AT.flour, 0, 'the flour'); await use(LOC.flour, 'the flour', () => held(ITEM.flour), [], undefined, 2); }
            await mix(ITEM.flour, item, dusted);
        }
        if (!held(ITEM.paper)) { await visit(AT.sacks, 0, 'the sacks'); await use(LOC.sacks, 'the sacks', () => held(ITEM.paper), [/it might be useful/i], undefined, 2); }
        await mix(ITEM.paper, dusted, print);
    }

    await q.follow<Step>(async () => next(await q.journal(JOURNAL), held(ITEM.match)), {
        start: async () => {
            await q.pack(AT.bank, [[ITEM.coins, 200], [ITEM.shark, 3]], [ITEM.pot]);
            if (!held(ITEM.pot)) await q.buy(ITEM.pot, 1, AT.arhein, /arhein/i, /^pot$/i);
            await go(AT.guard, 'the guard', 3); await talk(NPC.guard, 'the guard', [/sure, i'll help/i]);
        },
        prints: async () => {
            await thread();
            if (!held(ITEM.dagger) && !held(ITEM.dustedDagger) && !held(ITEM.unknown)) { await visit(AT.dagger, 0, 'the dagger', 1); await q.pickUp(ITEM.dagger, AT.dagger, 'the dagger', 1); await listen(() => false); }
            await fingerprint(ITEM.dagger, ITEM.dustedDagger, ITEM.unknown);
            for (const s of suspects()) {
                if (held(ITEM.match)) break;
                if (!held(s.silver) && !held(s.dusted) && !held(s.print)) { await visit(s.barrelAt, s.barrelLevel, `${s.name}'s barrel`); await use(s.barrel, `${s.name}'s barrel`, () => held(s.silver), [], undefined, 2); }
                await fingerprint(s.silver, s.dusted, s.print);
                await sdk.sendUseItemOnItem(q.slot(s.print)!.slot, q.slot(ITEM.unknown)!.slot);
                await sdk.waitForCondition(() => count(s.print) === 0 || held(ITEM.match), 4_000).catch(() => {}); await listen(() => false);
                console.log(`${s.name}: ${held(ITEM.match) ? 'guilty' : 'cleared'}`);
            }
        },
        poison: async () => {   // everyone bought poison for a chore; the killer's chore was never done
            await thread(); await visit(AT.salesman, 0, 'the poison salesman', 6);
            await talk(NPC.salesman, 'the poison salesman', [/who did you sell poison to/i]); await listen(() => false);
            for (const s of suspects()) {   // the innocent one's answer changes nothing
                await visit(s.at, s.level, s.name, 6); await talk(s.npc, s.name, [/why'd you buy poison/i]); await listen(() => false);
                await visit(s.excuseAt, s.excuseLevel, `what ${s.name} bought it for`); const l = (await sdk.scanNearbyLocs(8)).find(l => l.id === s.excuse);
                if (!l) throw new Error(`no ${s.excuse} for ${s.name}`);
                await sdk.sendInteractLoc(l.x, l.z, l.id, 2); await listen(() => false);
            }
        },
        guard: async () => { await visit(AT.guard, 0, 'the guard', 3); await talk(NPC.guard, 'the guard', [/i know who did it/i]); await listen(() => false); },
    });
}, { timeout: 45 * 60_000 });

if (import.meta.main) await main();
