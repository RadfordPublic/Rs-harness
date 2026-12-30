import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Throne of Miscellania, start to finish (after Heroes' Quest and the Fremennik Trials). The journal says where it is up to, so it can be stopped and run again.
// Support drains a little every day he is away, so it is done in one stay.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/miscellania.ts
const JOURNAL = 6518, SHARK = 385, SEERS = { x: 2726, z: 3491 }, EMOTE = { dance: 166, clap: 172, kiss: 11100 };
const ID = { law: 563, air: 556, coins: 995, axe: 1359, ore: 440, bar: 2351, logs: 1511, bow: 839, cake: 1897, ring: 1635, flowers: 2472, awful: 3894, good: 3895, treaty: 3896, nib: 3897, pen: 3898 };
const NPC = { king: 1373, queen: 1359, brand: 1371, astrid: 1372, ghrim: 1375, smith: 1376, guard: 1374, flowers: 1378, sailorOut: 1304, sailorBack: 1385 };
const LOC = { furnace: 4304, maple: 1307, up: 1742, stairs: 1743, queenUp: 1738, queenDown: 1740 };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    port: [0, 2726, 3491, 2629, 3692], furnace: [0, 2629, 3692, 2617, 3664], south: [0, 2580, 3845, 2506, 3850], north: [0, 2580, 3845, 2506, 3870], flowers: [0, 2580, 3845, 2514, 3865], smith: [0, 2580, 3845, 2551, 3896], maples: [0, 2580, 3845, 2545, 3868], palace: [0, 2580, 3845, 2614, 3869],
    guard: [1, 2506, 3850, 2506, 3856], king: [1, 2506, 3856, 2502, 3858], brand: [1, 2506, 3850, 2502, 3853], astrid: [1, 2506, 3870, 2502, 3867], queen: [1, 2614, 3869, 2612, 3876],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'queen' | 'recognise' | 'anthem' | 'bard' | 'correct' | 'show' | 'treaty' | 'pen' | 'support' | 'last';
const LINES: [RegExp, Step | 'done'][] = [
    [/QUEST COMPLETE/i, 'done'], [/I can start this quest/i, 'start'], [/need to get the support/i, 'support'], [/gave the King the giant pen/i, 'last'], [/King needs a large pen/i, 'pen'], [/should show this to King Vargas/i, 'treaty'], [/should show the anthem to Queen/i, 'show'],
    [/find someone to correct it/i, 'correct'], [/need to find a bard/i, 'bard'], [/will recognise Etceteria if it changes/i, 'anthem'], [/talked to Queen Sigrid/i, 'recognise'], [/negotiate peace/i, 'queen'],
];
/** The page keeps its old lines, so the furthest one counts. */
export function readJournal(text: string): Step | 'done' {
    const found = LINES.find(([re]) => re.test(text)); if (!found) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return found[1];
}
const WOO = ['Archery is a noble art!', "He's been very helpful.", "I'm quite fond of it myself.", 'That sounds like a good idea.', 'What happened next?', 'And what a great bard he makes!', "It's a lovely little country.", "I suppose you don't have much opportunity to.", 'Yes',
    'Be still, my heart.', "They don't understand your poetry as I do.", 'You will be the greatest bard!', 'A much nobler pursuit, to be sure.', 'How inspiring!', 'How poetic.', "That was lovely. I'm touched!", "I wouldn't presume to have the skill...", "I'm glad to hear it."];
/** What to tell Princess Astrid, or Prince Brand if the character is a woman. "Hahahaha!" is right about target practice and wrong about her family. */
export const woo = (options: string[]) => options.find(o => WOO.includes(o)) ?? (options.includes('You monster!') ? 'Hahahaha!' : undefined);

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot, h } = q;
    const go = (p: Place, d = 2) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const isle = () => me().worldZ > 3800 && me().worldZ < 3920, east = () => me().worldX > 2590;
    const kit = async () => {
        if (!q.near(SEERS, 60)) { if (held(ID.law)) await q.tele('camelot'); else await q.go(SEERS, 'the bank', 3); }
        await q.go(SEERS, 'the bank', 3); await q.dress();
        await q.pack(SEERS, [[ID.coins, 500], [ID.axe, 1], [ID.logs, 1], [ID.law, 2], [ID.air, 10], [SHARK, 4]], [ID.bow, ID.cake, ID.ring, [ID.bar, 1], ID.awful, ID.good, ID.treaty, ID.nib, ID.pen]);
        if (!held(ID.bar) && !held(ID.nib) && !held(ID.pen)) { await bot.openBank(); await q.take(ID.ore, 9); await bot.closeBank(); }
    };
    async function toIsle() {
        if (isle()) return;
        await kit();
        if (held(ID.ore)) {   // half the ore burns away
            await go('furnace'); for (let i = 0; i < 12 && held(ID.ore) && !held(ID.bar); i++) { const n = sdk.getInventory().filter(i => i.id === ID.ore).length; await q.use(LOC.furnace, 'the furnace', () => sdk.getInventory().filter(i => i.id === ID.ore).length < n, [], ID.ore); await sdk.waitForTicks(2); }
            if (!held(ID.bar)) throw new Error('all the iron was too impure');
        }
        await go('port', 4); await q.talk(NPC.sailorOut, 'the sailor', [/let's go/i]); await sdk.waitForCondition(isle, 30_000).catch(() => {}); await h.chat();
        if (!isle()) throw new Error(`the longship did not sail: ${q.last()}`);
    }
    async function ground() {
        if (me().level !== 1) return;
        await q.go(east() ? { x: 2614, z: 3869 } : { x: 2506, z: me().worldZ > 3863 ? 3870 : 3850 }, 'the landing', 2);   // the stairs are doors away from the rooms
        await q.use(east() ? LOC.queenDown : LOC.stairs, 'the stairs down', () => me().level === 0, [], undefined, east() ? 1 : 3);
    }
    async function outside(p: Place, d = 2) { await toIsle(); await ground(); await go(p, d); }
    async function room(who: 'king' | 'brand' | 'astrid') {
        await toIsle(); const side = who === 'astrid' ? 'north' : 'south', there = () => me().level === 1 && !east() && (me().worldZ > 3863) === (who === 'astrid');
        if (!there()) { await ground(); await go(side); await q.use(LOC.up, 'the stairs', () => me().level === 1); }
        if (who === 'king' && /I can start this quest/i.test(page) && me().worldZ < 3857) { await go('guard', 2); await q.talk(NPC.guard, 'the guard', []); }
        await go(who, 3);
    }
    const court = async (who: 'king' | 'brand', npc: number = NPC[who], answers: RegExp[] = []) => { await room(who); await q.talk(npc, npc === NPC.ghrim ? 'Ghrim' : who, answers); await sdk.waitForTicks(3); };
    async function queen() {
        if (!(me().level === 1 && east())) { await outside('palace'); await q.use(LOC.queenUp, "the queen's stairs", () => me().level === 1); }
        await go('queen', 3); await q.talk(NPC.queen, 'Queen Sigrid'); await sdk.waitForTicks(3);
    }
    /** Talk, flowers, a dance, a bow, a kiss, a ring (the Prince: applause and a cake): whatever they are not ready for yet they simply turn down. */
    async function marry() {
        if (/agreed to marry me/i.test(page)) return;
        const [who, gift, emotion] = /Princess to agree/i.test(page) ? ['astrid', ID.bow, EMOTE.dance] as const : ['brand', ID.cake, EMOTE.clap] as const;
        if (!held(ID.ring)) throw new Error('a ring is needed for the wedding');
        if (!held(ID.flowers)) { await outside('flowers', 4); await q.talk(NPC.flowers, 'the flower girl', [/yes, please/i]); if (!held(ID.flowers)) throw new Error('no flowers'); }
        await room(who);
        const answer = { test: (o: string) => woo(sdk.getDialog()?.options.map(x => x.text) ?? []) === o } as RegExp, her = () => sdk.getNearbyNpcs().find(n => n.id === NPC[who]);
        const give = async (id: number) => { const n = her(); if (held(id) && n) { await q.useOn(slot(id)!.slot, n); await q.listen(() => !held(id), [answer]); await h.chat([answer]); } };
        const emote = async (button: number) => { await sdk.sendClickComponent(button); await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {}); await h.chat([answer]); };
        for (let i = 0; i < 16 && held(ID.ring); i++) {
            await q.talk(NPC[who], who, [answer]);
            await give(ID.flowers); await emote(emotion); await give(gift); await emote(EMOTE.kiss); await give(ID.ring);
        }
        if (held(ID.ring)) throw new Error(`${who} won't have him: ${q.last()}`);
    }
    /** Every maple log he cuts for Lumberjack Leif is worth a little support. */
    async function support() {
        await outside('maples', 3); let logs = 0;
        for (let i = 0; i < 200 && logs < 70; i++) {
            const tree = (await sdk.scanNearbyLocs(14)).filter(l => l.id === LOC.maple).sort((a, b) => a.distance - b.distance)[0], t = sdk.getState()!.tick;
            if (!tree) { await sdk.waitForTicks(8); continue; }
            await sdk.sendInteractLoc(tree.x, tree.z, tree.id, 1);
            await sdk.waitForCondition(s => s.tick > t + 40 || !s.nearbyLocs.some(l => l.id === LOC.maple && l.x === tree.x && l.z === tree.z), 30_000).catch(() => {});
            const said = sdk.getState()!.gameMessages.filter(m => m.tick >= t); logs += said.filter(m => /give them to Lumberjack Leif/i.test(m.text)).length;
            if (sdk.getState()!.dialog.isOpen) await h.chat();
        }
        console.log(`${logs} maple logs given`);
    }

    let page = '';
    await q.follow<Step>(async () => readJournal(page = await q.journal(JOURNAL)), {
        start: () => court('king', NPC.king, [/if I may be so bold/i]),
        queen, anthem: queen, show: async () => { if (!held(ID.good)) await court('brand'), await court('king', NPC.ghrim, [/anything else/i]); await queen(); },
        recognise: () => court('king'),
        bard: () => court('brand'),
        correct: async () => { if (!held(ID.awful)) await court('brand'); await court('king', NPC.ghrim, [/what am I meant to be doing/i]); },
        treaty: async () => { if (!held(ID.treaty)) await queen(); await court('king'); },
        pen: async () => {
            if (!held(ID.pen)) {
                if (!held(ID.nib)) { await outside('smith', 4); await q.talk(NPC.smith, 'Derrik', [/slightly strange request/i]); await sdk.waitForTicks(2); }
                await q.mix(ID.logs, ID.nib, ID.pen);
            }
            await court('king');
        },
        support: async () => { await marry(); await support(); await court('king'); },
        last: async () => { await marry(); await court('king'); await sdk.waitForTicks(8); },
    });
}, { timeout: 120 * 60_000 });
