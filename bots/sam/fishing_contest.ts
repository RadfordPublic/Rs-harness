import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Fishing Contest, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/fishing_contest.ts
// Garlic in the pipe drives the vampire off his spot, and only there do red vine worms catch giant carp. Needs a spade in the bank.
const JOURNAL = 7359;
const ITEM = { worm: 25, trophy: 26, pass: 27, rod: 307, shark: 385, water: 555, air: 556, law: 563, spade: 952, coins: 995, garlic: 1550 };
const NPC = { bonzo: 225, dwarf: 232, spot: 234 };
const LOC = { pipe: 41, gate: 47, railing: 51, stairs: 1722, cupboard: 2612, openCupboard: 2613 };
const AT = {
    seers: { x: 2724, z: 3493 }, garlicStairs: { x: 3098, z: 3267 }, cupboard: { x: 3097, z: 3268 }, rods: { x: 2834, z: 3443 }, dwarf: { x: 2821, z: 3486 },
    railing: { x: 2661, z: 3500 }, vines: { x: 2632, z: 3497 }, gate: { x: 2643, z: 3441 }, pipe: { x: 2638, z: 3446 }, bonzo: { x: 2641, z: 3438 },
};

export type Step = 'start' | 'compete' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [[/QUEST COMPLETE/, 'done'], [/take the Trophy back/i, 'finish'], [/fishing spot in the contest|gave me a Fishing Contest Pass/i, 'compete'], [/I can start this quest/i, 'start']];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, go, use, talk, tele } = q;
    const worms = () => sdk.getInventory().filter(i => i.id === ITEM.worm).reduce((a, i) => a + i.count, 0);
    async function kit() {
        if (!near(AT.seers, 40)) await tele('camelot');
        await q.pack(AT.seers, [[ITEM.coins, 300], [ITEM.law, 4], [ITEM.air, 20], [ITEM.water, 2], [ITEM.spade, 1], [ITEM.shark, 5]], [ITEM.pass, ITEM.garlic, ITEM.rod, ITEM.trophy]);
    }
    /** Morgan's cupboard, upstairs in Draynor. */
    async function fetchGarlic() {
        if (held(ITEM.garlic)) return;
        await tele('falador');
        await go(AT.garlicStairs, "Morgan's house", 1); await use(LOC.stairs, 'the stairs', () => me().level === 1); await go(AT.cupboard, 'the cupboard', 1);
        for (let i = 0; i < 6 && !held(ITEM.garlic); i++) {
            const c = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.cupboard || l.id === LOC.openCupboard);
            if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1);
            await sdk.waitForTicks(4); await h.chat();
        }
        if (!held(ITEM.garlic)) throw new Error(`no garlic: ${q.last()}`);
        await tele('camelot');
    }
    async function dwarf(answers: RegExp[] = []) { await go(AT.dwarf, 'the dwarf'); await talk(NPC.dwarf, 'the dwarf', answers); }
    /** A plain click inside the fence: walkTo opens the gate he stands beside and is put back outside. */
    async function step(t: { x: number; z: number }, what: string, d = 2) {
        for (let i = 0; i < 4 && !near(t, d); i++) { await sdk.sendWalk(t.x, t.z); await sdk.waitForCondition(() => near(t, Math.min(d, 1)), 6_000).catch(() => {}); }
        if (!near(t, d)) throw new Error(`stuck: could not reach ${what} from ${h.pos()}`);
    }
    const inside = () => me().worldX <= 2642 && me().worldX > 2622 && me().worldZ > 3408 && me().worldZ < 3450;

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (!held(ITEM.spade)) await kit();
            await fetchGarlic(); await q.buy(ITEM.rod, 1, AT.rods, /^harry$/i, /^fishing rod$/i);
            await dwarf([/what was down those stairs/i, /Why not\?/i, /If you were my friend/i, /let's be friends/i, /how am I meant to do that/i, /alright at fishing/i, /need another competition pass/i]);
        },
        compete: async () => {
            if (!inside()) {
                if (!held(ITEM.rod)) await kit();   // another script banked his things
                else if (me().level || !near(AT.railing, 90)) await tele('camelot');
                if (!held(ITEM.pass)) await dwarf([/need another competition pass/i]);
                if (worms() < 4) {
                    const inWood = () => me().worldX >= 2662;   // the wood lies east of the railing
                    if (!inWood() || !near(AT.vines, 45)) { await go(AT.railing, 'the loose railing', 1); await use(LOC.railing, 'the loose railing', inWood); }
                    await go(AT.vines, 'the vines', 3);
                    const vines = (await sdk.scanNearbyLocs(8)).filter(l => /^vine$/i.test(l.name)).sort((a, b) => a.distance - b.distance);
                    for (let i = 0, had = 0; i < vines.length && worms() < 4; had === worms() && i++) {   // the inner ones are hemmed in by the rest: on to the next
                        had = worms(); await sdk.sendInteractLoc(vines[i]!.x, vines[i]!.z, vines[i]!.id, 1);
                        await sdk.waitForTicks(5);
                    }
                    if (worms() < 4) throw new Error(`only ${worms()} worms: ${q.last()}`);
                    await go({ x: 2662, z: 3500 }, 'the way out', 1); await use(LOC.railing, 'the loose railing', () => !inWood());
                }
                await go(AT.gate, 'the contest gate', 1); await use(LOC.gate, 'the contest gate', inside);
            }
            if (held(ITEM.garlic)) { await step(AT.pipe, 'the pipe', 0);   // it only answers from its own tile
                await use(LOC.pipe, 'the pipe', () => !held(ITEM.garlic), [], ITEM.garlic); await sdk.waitForTicks(4); }
            await step(AT.bonzo, 'Bonzo'); await talk(NPC.bonzo, 'Bonzo', [/I'll enter the competition/i]); await q.listen(() => false);
            for (let i = 0; i < 20 && !held(ITEM.trophy); i++) {
                const s = sdk.getNearbyNpcs().find(n => n.id === NPC.spot), had = worms();
                if (s) await sdk.sendInteractNpc(s.index, 1);
                await sdk.waitForCondition(s => s.dialog.isOpen || worms() < had, 15_000).catch(() => {}); await sdk.waitForTicks(2); await h.chat();
            }
            if (!held(ITEM.trophy)) throw new Error(`no trophy: ${q.last()}`);
        },
        finish: async () => {
            if (inside()) { await step({ x: 2642, z: 3441 }, 'the gate'); await use(LOC.gate, 'the gate', () => !inside()); }
            await dwarf();
        },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
