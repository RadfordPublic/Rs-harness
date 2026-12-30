import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Scorpion Catcher, start to finish (after the bar crawl: one scorpion lives in the Barbarian Outpost). Stopped halfway, run it again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/scorpion_catcher.ts
const JOURNAL = 7373, SHARK = 385, DUSTY = 1590;
const NPC = { thormac: 389, seer: 388, spiders: 385, outpost: 386, monastery: 387 };
const LOC = { up: 1747, down: 1746, cellar: 1759, wall: 2117, monasteryUp: 2641 };
/** Which scorpions each cage holds, by the scorpion's own number. */
export const CAGES: Record<number, number[]> = { 456: [], 457: [385], 458: [385, 386], 459: [385, 387], 460: [386], 461: [386, 387], 462: [387], 463: [385, 386, 387] };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    tower: [0, 2757, 3478, 2701, 3407], tower1: [1, 2701, 3407, 2704, 3404], tower2: [2, 2704, 3404, 2700, 3405], seer: [0, 2757, 3478, 2715, 3484], cellar: [0, 2965, 3380, 2884, 3398], gate: [0, 2884, 9798, 2924, 9803], wall: [0, 2923, 9803, 2875, 9800],
    monastery: [0, 2965, 3380, 3057, 3484], clothes: [1, 3057, 3484, 3058, 3487],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'seer' | 'catch' | 'finish';
export function readJournal(text: string, cage?: number): Step | 'done' {
    if (/QUEST COMPLETE/i.test(text)) return 'done';
    if (/I can start this quest/i.test(text)) return 'start';
    if (/need to go to the Seers/i.test(text)) return 'seer';
    if (!/first Kharid Scorpion/i.test(text)) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return cage !== undefined && CAGES[cage]?.length === 3 ? 'finish' : 'catch';
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me } = q, SEERS = { x: 2726, z: 3491 };
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const cage = () => sdk.getInventory().find(i => i.id in CAGES)?.id, caught = (id: number) => CAGES[cage() ?? 456]!.includes(id);
    async function kit() {
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(SEERS, [[563, 6], [556, 30], [555, 3], [SHARK, 6], [DUSTY, 1]], Object.keys(CAGES).map(Number));
    }
    const kitted = async () => { if (!q.held(563) || !q.held(555) || !q.held(DUSTY)) await kit(); };
    async function thormac(answers: RegExp[]) {
        if (!q.near({ x: 2702, z: 3405 }, 90)) await q.tele('camelot');
        await go('tower'); await q.use(LOC.up, 'the ladder', () => me().level === 1);
        await go('tower1'); await q.use(LOC.up, 'the ladder', () => me().level === 2);
        await go('tower2'); await q.use(LOC.up, 'the ladder', () => me().level === 3);
        await q.talk(NPC.thormac, 'Thormac', answers);
        for (let i = 0; i < 3 && me().level > 0; i++) { const was = me().level; await q.use(LOC.down, 'the ladder down', () => me().level < was); }
    }
    async function grab(id: number) {
        for (let i = 0; i < 20 && !caught(id); i++) {
            const n = sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
            if (n) await q.useOn(sdk.getInventory().find(i => i.id in CAGES)!.slot, n);
            await sdk.waitForCondition(() => caught(id), n ? 6_000 : 10_000).catch(() => {});
        }
        if (!caught(id)) throw new Error(`scorpion ${id} got away: ${q.last()}`);
        console.log(`caught scorpion ${id}, hp ${me().hp}`);
    }

    await kitted();   // the cage has to be on him for the journal to count it
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL), cage()), {
        start: () => thormac([/what do you need assistance/i, /how would I go about catching/i, /I will do it then/i]),
        seer: async () => { if (!q.near(SEERS, 90)) await q.tele('camelot'); await go('seer', 4); await q.talk(NPC.seer, 'the seer', [/locate some scorpions/i, /Thormac sent me/i]); await sdk.waitForCondition(s => s.dialog.isOpen, 12_000).catch(() => {}); await q.listen(() => false); },
        catch: async () => {
            await kitted(); if (cage() === undefined) throw new Error('the cage is lost: ask Thormac for another');
            if (!caught(NPC.spiders)) {
                await q.tele('falador'); await go('cellar'); await q.use(LOC.cellar, 'the dungeon', () => me().worldZ > 9000);
                await go('gate'); if (!(await q.h.dustyGate(true))) throw new Error(`stuck at the dusty key gate: ${q.last()}`);
                await go('wall'); await q.use(LOC.wall, 'the old wall', () => me().worldZ < 9799); await grab(NPC.spiders);
            }
            if (!caught(NPC.monastery)) {
                await q.tele('falador'); await go('monastery'); await q.use(LOC.monasteryUp, 'the monastery ladder', () => me().level === 1, [/join your order/i]);
                await go('clothes', 2); await grab(NPC.monastery);
            }
            if (!caught(NPC.outpost)) { await q.tele('camelot'); await q.outpost(true); await grab(NPC.outpost); await q.outpost(false); }
        },
        finish: () => thormac([]),
    });
}, { timeout: 90 * 60_000 });
