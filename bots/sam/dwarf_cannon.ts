import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Dwarf Cannon, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/dwarf_cannon.ts
const JOURNAL = 7356;
const ITEM = { remains: 0, toolkit: 1, notes: 3, mould: 4, railing: 14, shark: 385, air: 556, water: 555, law: 563, coins: 995 };
const NPC = { child: 207, commander: 208, nulodion: 209 };
const LOC = { crate: 1, cave: 2, cannon: 5, mud: 13, ladderTop: 1746, ladder: 1747 };
const AT = {
    seers: { x: 2724, z: 3493 }, commander: { x: 2570, z: 3463 }, tower: { x: 2570, z: 3442 }, cave: { x: 2623, z: 3391 }, crate: { x: 2571, z: 9851 }, mud: { x: 2620, z: 9797 }, cannon: { x: 2576, z: 3462 }, nulodion: { x: 3014, z: 3453 },
};
/** The six broken railings: [loc id, x, z]. */
const RAILINGS = [[15, 2556, 3475], [16, 2558, 3472], [17, 2557, 3464], [18, 2559, 3462], [19, 2564, 3460], [20, 2572, 3460]] as const;

export type Step = 'start' | 'railings' | 'tower' | 'cave' | 'child' | 'report' | 'cannon' | 'nulodion' | 'finish';
/** What is done stays in the journal, so the furthest line decides. Three pages say only "speak to the Commander again": he sorts those out, bar the last. */
export function readJournal(text: string, notes = false): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/speak to the Commander again/i, notes ? 'finish' : 'report'], [/find Nulodion/i, 'nulodion'], [/fix the multicannon/i, 'cannon'], [/find the Dwarf child/i, 'child'], [/find the Goblin base/i, 'cave'],
        [/take them back to the Commander|check up on his guards/i, 'tower'], [/report back to the Commander/i, 'report'], [/fix the broken railings/i, 'railings'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, near, held, go, use, talk, tele } = q;
    const under = () => me().worldZ > 9000;
    async function commander() {
        if (under()) { await go(AT.mud, 'the mud pile', 1); await use(LOC.mud, 'the mud pile', () => !under()); }
        while (me().level) { const l = me().level; await use(LOC.ladderTop, 'the ladder down', () => me().level < l); }
        if (!near(AT.commander, 250)) await tele('camelot');
        await go(AT.commander, 'the Commander');
        await talk(NPC.commander, 'the Commander', [/I'd love to help/i, /I'll see what I can do/i, /just for you/i]);
        await sdk.waitForTicks(3); await q.listen(() => false, [/just for you/i]);
    }
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL), held(ITEM.notes) || held(ITEM.mould)), {
        start: async () => {
            if (!near(AT.seers, 40)) await tele('camelot');
            await q.pack(AT.seers, [[ITEM.coins, 100], [ITEM.law, 5], [ITEM.air, 30], [ITEM.water, 3], [ITEM.shark, 6]]);
            await commander();
        },
        railings: async () => {
            for (const [id, x, z] of RAILINGS) for (let i = 0; ; i++) {
                if (i > 15) throw new Error(`railing ${id} won't mend: ${q.last()}`);
                if (!held(ITEM.railing)) { await commander(); if (!held(ITEM.railing)) return; }   // none given back means all six are done
                await go({ x, z }, 'a broken railing', 1); await sdk.sendInteractLoc(x, z, id, 1);
                await q.listen(() => /no problems|already fixed/i.test(q.last()), [/Try to replace/i]); await sdk.waitForTicks(4);
                if (/no problems|already fixed/i.test(q.last())) break;
            }
            await commander();
        },
        report: commander,
        tower: async () => {
            if (!held(ITEM.remains)) {
                await go(AT.tower, 'the watchtower', 1);
                while (me().level < 2) { const l = me().level; await use(LOC.ladder, 'the ladder up', () => me().level > l); }
                await q.pickUp(ITEM.remains, { x: 2567, z: 3443 }, "the guard's remains", 2);
            }
            await commander();
        },
        cave: async () => { await go(AT.cave, 'the goblin cave', 1); await use(LOC.cave, 'the goblin cave', under); },
        child: async () => {
            if (!under()) { await go(AT.cave, 'the goblin cave', 1); await use(LOC.cave, 'the goblin cave', under); }
            await go(AT.crate, 'the crate', 1); const c = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.crate);
            if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1);
            await sdk.waitForTicks(5); await q.listen(() => false); await sdk.waitForTicks(5);
        },
        cannon: async () => {
            if (!held(ITEM.toolkit)) await commander();
            await go(AT.cannon, 'the cannon', 1);
            const parts = [/^pipe$/i, /^barrel$/i, /^axle$/i, /^shaft$/i], mended = new Set<number>();
            for (let i = 0; i < 40; i++) {
                const next = parts.findIndex((_, n) => !mended.has(n));
                await sdk.sendInteractLoc(2577, 3461, LOC.cannon, 1);
                await q.listen(() => false, next < 0 ? [] : [parts[next]!]); await sdk.waitForTicks(3);
                if (/manage to fix it|already fixed/i.test(q.last()) && next >= 0) mended.add(next);
                if (next < 0 && /inspect the multi cannon/i.test(q.last())) break;
            }
        },
        nulodion: async () => { await tele('falador'); await go(AT.nulodion, 'Nulodion', 1); await go({ x: 3012, z: 3453 }, 'his shed', 1); await talk(NPC.nulodion, 'Nulodion'); },
        finish: commander,
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
