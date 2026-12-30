import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import type { Pt } from '../shared/lib';

// The Grand Tree, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/grand_tree.ts
const JOURNAL = 7361;
const ITEM = { bark: 783, book: 784, journal: 785, scroll: 786, order: 787, key: 788, twigs: [789, 790, 791, 792], rock: 793, plans: 794, shark: 385, coins: 995, law: 563, air: 556 };
const NPC = { pilot: 170, hazelmere: 669, king: 670, glough: 671, anita: 672, charlie: 673, foreman: 674, femi: 676, demon: 677 };
const LOC = {
    gate: 190, treeDoor: 1967, cupboard: 2434, cupboardOpen: 2435, chest: 2436, yardGate: 2438, pillars: [2440, 2441, 2442, 2443], trapdoor: 2444, climbTree: 2447, ladder: 1747, ladderTop: 1746,
    treeLadder: [1747, 1748, 2884, 1746], stairs: 1742,
};
const AT = {
    bank: { x: 2655, z: 3283 }, gate: { x: 2461, z: 3381 }, treeDoor: { x: 2465, z: 3491 }, king: { x: 2466, z: 3497 }, treeLadder: { x: 2466, z: 3496 }, gloughLadder: { x: 2476, z: 3462 }, glough: { x: 2477, z: 3463 },
    hazelLadder: { x: 2677, z: 3088 }, anitaStairs: { x: 2389, z: 3511 }, charlie: { x: 2465, z: 3496 }, pilot: { x: 2465, z: 3500 }, crash: { x: 2917, z: 3058 }, yardGate: { x: 2943, z: 3041 }, foreman: { x: 2999, z: 3043 },
    femi: { x: 2461, z: 3380 }, cupboard: { x: 2477, z: 3464 }, chest: { x: 2482, z: 3463 }, climbTree: { x: 2484, z: 3463 }, pillars: { x: 2486, z: 3466 }, caveKing: { x: 2464, z: 9896 },
};
/** Where the last Daconia rock can be, one of these at random. */
const ROOTS: Pt[] = [[2467, 9896], [2465, 9891], [2468, 9890], [2473, 9897], [2481, 9904], [2485, 9885], [2490, 9889], [2456, 9886], [2457, 9881], [2455, 9874], [2467, 9872], [2452, 9893], [2444, 9893], [2443, 9878], [2439, 9881]].map(([x, z]) => ({ x: x!, z: z! }));
const MESSAGE = [/I think so!/i, /A man came to me with the King's seal/i, /I gave the man Daconia rocks/i, /And Daconia rocks will kill the tree/i, /None of the above/i];

export type Step = 'start' | 'hazelmere' | 'message' | 'glough' | 'king' | 'charlie' | 'search' | 'accuse' | 'shipyard' | 'invoice' | 'key' | 'plans' | 'twigs' | 'demon' | 'caves' | 'rock';
/** Lines of finished stages stay (some in other words), so the furthest one decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/King Narnode has seen the light/i, 'rock'], [/He should be in these caves/i, 'caves'], [/investigate what's behind the trap ?door/i, 'demon'], [/gave me some twigs/i, 'twigs'],
        [/talk to the King and see what he says/i, 'plans'], [/I ask Anita for the keys/i, 'key'], [/I have an invoice/i, 'invoice'], [/The password is/i, 'shipyard'], [/I should go speak to him again/i, 'accuse'],
        [/agreed to search Glough's house/i, 'search'], [/said I can speak to Charlie/i, 'charlie'], [/Maybe I should have a chat with King Narnode/i, 'king'], [/The King wants me to tell Glough/i, 'glough'],
        [/need to give the message to King Narnode/i, 'message'], [/He has asked me to take a sample/i, 'hazelmere'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 500)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, go, use, talk, listen } = q;
    const inTree = () => me().level > 0 ? Math.abs(me().worldX - 2466) < 9 && me().worldZ > 3485 : me().worldZ >= 3493 && me().worldZ <= 3505 && Math.abs(me().worldX - 2466) < 9;
    const inGlough = () => me().level > 0 && me().worldZ < 3475 && me().worldZ > 3455 && me().worldX > 2465 && me().worldX < 2495;
    const inCave = () => me().worldZ > 9800;
    const inStronghold = () => me().worldZ >= 3385 && me().worldZ < 3530 && me().worldX > 2360 && me().worldX < 2500;

    /** One ladder up or down at a time inside the Grand Tree. */
    async function treeFloor(to: number) {
        while (me().level !== to) {
            const from = me().level, up = to > from;
            await go(AT.treeLadder, 'the ladder', 1);
            await use(LOC.treeLadder[from]!, 'the ladder', () => me().level !== from, [], undefined, from === 1 || from === 2 ? (up ? 2 : 3) : 1);
        }
    }
    /** Back to the ground from wherever a step left him. */
    async function ground() {
        if (me().level === 0) return;
        if (inTree()) return treeFloor(0);
        if (inGlough()) {
            if (me().level === 2) await use(2448, 'the tree', () => me().level === 1);
            await go(AT.glough, 'the ladder', 2); return use(LOC.ladderTop, 'the ladder', () => me().level === 0);
        }
        for (let i = 0; i < 3 && me().level > 0; i++) await q.h.climb('down', /stair|ladder/i);
    }
    async function outOfTree() {
        await ground();
        if (!inTree()) return;
        await go({ x: 2465, z: 3494 }, 'the tree door', 1); await use(LOC.treeDoor, 'the tree door', () => !inTree());
    }
    async function stronghold() {
        await ground();
        if (inStronghold()) return;
        await go(AT.gate, 'the stronghold gate', 1);
        await use(LOC.gate, 'the stronghold gate', inStronghold, [/OK then/i]);
    }
    async function tree() {
        if (inTree()) return;
        await stronghold(); await go(AT.treeDoor, 'the tree door', 1); await use(LOC.treeDoor, 'the tree door', inTree);
    }
    async function king(answers: RegExp[] = [], ok = () => false) {
        await tree(); await treeFloor(0); await go(AT.king, 'King Narnode');
        await talk(NPC.king, 'King Narnode', answers); await listen(ok, answers);
    }
    async function glough() {
        if (inGlough()) return;
        await stronghold(); await outOfTree(); await go(AT.gloughLadder, "Glough's ladder", 1); await use(LOC.ladder, "Glough's ladder", inGlough);
    }
    async function charlie() {
        await tree(); await treeFloor(3); await go(AT.charlie, 'Charlie', 1);
        const c = sdk.getNearbyNpcs().find(n => n.id === NPC.charlie);
        if (!c) throw new Error('Charlie is not in his cell');
        await sdk.sendInteractNpc(c.index, 1);   // through the bars, which talkTo won't try
        await listen(() => false);
    }
    async function cave() {
        if (inCave()) return;
        await glough();
        if (me().level === 1) { await go(AT.climbTree, 'the tree', 1); await use(LOC.climbTree, 'the tree', () => me().level === 2); }
        await use(LOC.trapdoor, 'the trapdoor', inCave);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (me().worldX > 2850) await q.tele('camelot');
            await go(AT.bank, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
            await q.pack(AT.bank, [[ITEM.coins, 2000], [ITEM.law, 3], [ITEM.air, 15], [ITEM.shark, 12]]);
            await king([/You seem worried/i, /I'd be happy to help/i], () => held(ITEM.book));
            await listen(() => false);
        },
        hazelmere: async () => {
            await outOfTree();
            await leaveStronghold();
            await go(AT.hazelLadder, "Hazelmere's ladder", 1); await use(LOC.ladder, "Hazelmere's ladder", () => me().level === 1);
            await talk(NPC.hazelmere, 'Hazelmere'); await listen(() => held(ITEM.scroll));
        },
        message: () => king(MESSAGE),
        glough: async () => { await glough(); await talk(NPC.glough, 'Glough'); },
        king: () => king(),
        charlie,
        search: async () => {
            await glough(); await go(AT.cupboard, 'the cupboard', 1);
            for (let i = 0; i < 6 && !held(ITEM.journal); i++) {
                const open = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.cupboardOpen);
                if (open) await use(LOC.cupboardOpen, 'the cupboard', () => held(ITEM.journal), [], undefined, 2);
                else { await sdk.sendInteractLoc(2476, 3465, LOC.cupboard, 1); await sdk.waitForTicks(4); }
            }
        },
        accuse: async () => {   // he has the guards throw you in jail, and the King lets you out
            await glough(); await talk(NPC.glough, 'Glough');
            await sdk.waitForCondition(() => me().level === 3, 30_000).catch(() => {});
            await listen(() => false);
        },
        shipyard: async () => {
            const karamja = () => me().worldX > 2800 && me().worldZ < 3200, inYard = () => me().worldX >= 2945 && me().worldZ < 3100;
            if (!karamja()) {
                await tree(); await treeFloor(3); await go(AT.pilot, 'the pilot', 2);
                await talk(NPC.pilot, 'the pilot', [/Take me to Karamja please/i]); await listen(() => false);
            }
            if (!inYard()) {
                await go(AT.yardGate, 'the shipyard gate', 1);
                await use(LOC.yardGate, 'the shipyard gate', inYard, [/Glough sent me/i, /^Ka\.$/, /^Lu\.$/, /^Min\.$/]);
            }
            await go(AT.foreman, 'the foreman', 3);
            const answers = [/Sadly his wife/i, /He loves worm holes/i, /^Anita\.$/];
            await talk(NPC.foreman, 'the foreman', answers); await listen(() => held(ITEM.order), answers);
        },
        invoice: async () => {
            if (me().worldX > 2800) await q.tele('camelot');
            if (!inStronghold() && !inTree()) {   // the guards have orders to keep him out, so Femi smuggles him in
                await go(AT.femi, 'Femi', 2); await talk(NPC.femi, 'Femi', [/OK then, I'll pay/i]);
                await sdk.waitForCondition(inStronghold, 15_000).catch(() => {}); await listen(() => false);
                if (!inStronghold()) throw new Error(`Femi did not get him in: ${q.last()}`);
            }
            await charlie();
        },
        key: async () => {
            if (!held(ITEM.key)) {
                await stronghold(); await outOfTree();
                await go(AT.anitaStairs, "Anita's stairs", 1); await use(LOC.stairs, "Anita's stairs", () => me().level === 1);
                await talk(NPC.anita, 'Anita'); await listen(() => held(ITEM.key));
            }
            await ground(); await glough();
            await go(AT.chest, 'the chest', 1); await use(LOC.chest, 'the chest', () => held(ITEM.plans), [], ITEM.key);
        },
        plans: () => king([], () => held(ITEM.twigs[3]!)),
        twigs: async () => {   // T, U, Z, O on the pillars, each on its own letter
            await glough();
            if (me().level === 1) { await go(AT.climbTree, 'the tree', 1); await use(LOC.climbTree, 'the tree', () => me().level === 2); }
            for (const [i, twig] of ITEM.twigs.entries()) if (held(twig)) await use(LOC.pillars[i]!, 'the pillar', () => !held(twig), [], twig);
            await listen(() => false);
        },
        demon: async () => {
            const demon = () => sdk.getNearbyNpcs().find(n => n.id === NPC.demon);
            if (inCave() && !demon()) throw new Error('in the cave without the demon');
            await cave();
            await sdk.waitForCondition(() => !!demon(), 60_000).catch(() => {}); await listen(() => false);
            if (!demon()) throw new Error('the demon never came');
            await q.fight(NPC.demon, 'the black demon', () => !demon() || demon()!.hp === 0);
            await sdk.waitForTicks(6);
        },
        caves: async () => { await cave(); await go(AT.caveKing, 'King Narnode', 3); await talk(NPC.king, 'King Narnode'); await listen(() => false); },
        rock: async () => {
            await cave();
            for (const r of ROOTS) {
                if (held(ITEM.rock)) break;
                await go(r, 'a root', 3);
                const root = (await sdk.scanNearbyLocs(6)).find(l => l.x === r.x && l.z === r.z && /root/i.test(l.name));
                if (!root) { await q.h.scan(`no root at (${r.x}, ${r.z})`); continue; }
                for (const [dx, dz] of [[0, 0], [3, 0], [0, -1], [-1, 0], [0, 4]] as const) {   // some can only be reached from one side
                    if (dx || dz) await q.h.walk({ x: r.x + dx, z: r.z + dz }, 'round the root', 0);
                    await sdk.sendInteractLoc(root.x, root.z, root.id, 1);
                    await listen(() => held(ITEM.rock));
                    if (!/can't reach/i.test(q.last())) break;
                }
            }
            if (!held(ITEM.rock)) throw new Error('no Daconia rock under any root');
            await go(AT.caveKing, 'King Narnode', 3); await talk(NPC.king, 'King Narnode');
        },
    });

    /** Out through the stronghold's gate, going south. */
    async function leaveStronghold() {
        if (!inStronghold()) return;
        await go({ x: 2461, z: 3386 }, 'the stronghold gate', 1); await use(LOC.gate, 'the stronghold gate', () => !inStronghold());
    }
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
