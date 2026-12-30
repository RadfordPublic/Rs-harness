import { runScript } from '../../sdk/runner';
import { morytania } from '../shared/morytania';
import { once, questing } from '../shared/quest';

// In Search of the Myreque, start to finish (after Nature Spirit). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/myreque.ts
const JOURNAL = 11907, SHARK = 385;
const ID = { law: 563, air: 556, fire: 554, water: 555, coins: 995, iron: 440, coal: 453, steel: 2353, nails: 1539, hammer: 2347, plank: 960, pouch: 2958, emptyPouch: 2957, sickle: 2963 };
/** What the Myreque want: [item, how many, name at the anvil, bars each]. */
const WEAPONS: [number, number, string, number][] = [[1295, 1, 'steel longsword', 2], [1281, 2, 'steel sword', 1], [1207, 1, 'steel dagger', 1], [1424, 1, 'steel mace', 1], [1339, 1, 'steel warhammer', 3]];
const NPC = { vanstrom: [1577, 1576], cyreg: 1567, curpile: 1568, veliaf: 1569, hound: 1575 };
const LOC = { swampGate: 3506, furnace: 2781, boat: 5051, tree: 5005, rung: 5002, broken: 5003, doors: 5060, stalagmite: 5050, tunnel: 5046, wall: 5052, ladder: 5054 };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    inn: [0, 3443, 3458, 3503, 3476], swampGate: [0, 3503, 3476, 3444, 3459], cyreg: [0, 3444, 3457, 3521, 3285], logs: [0, 3444, 3457, 3413, 3360], cyregFromLogs: [0, 3413, 3360, 3521, 3285], bank: [0, 2965, 3380, 2946, 3369], furnace: [0, 2946, 3369, 2973, 3370], anvil: [0, 2973, 3370, 2951, 3450], planks: [0, 2757, 3478, 2553, 3575],
    tree: [0, 3498, 3380, 3502, 3425], curpile: [0, 3503, 3433, 3508, 3439], doors: [0, 3508, 3439, 3509, 3446], stalagmite: [0, 3500, 9811, 3491, 9825], veliaf: [3, 3505, 9832, 3506, 9837],
    sani: [3, 3505, 9832, 3508, 9836], harold: [3, 3505, 9832, 3504, 9836], radigad: [3, 3505, 9832, 3509, 9832], polmafi: [3, 3505, 9832, 3513, 9838], ivan: [3, 3505, 9832, 3513, 9842], tunnel: [0, 3506, 9837, 3506, 9833], wall: [0, 3491, 9824, 3480, 9836], ladder: [0, 3480, 9837, 3477, 9845],
} as const;
type Place = keyof typeof WALKS;
const MEMBERS = { sani: 1570, harold: 1571, radigad: 1572, polmafi: 1573, ivan: 1574 };
const QUIZ: [RegExp, RegExp][] = [[/youngest member/i, /ivan strom/i], [/only female/i, /sani piliu/i], [/leader of the/i, /veliaf hurtz/i], [/scholar/i, /polmafi/i], [/boatman's name/i, /cyreg paddlehorn/i], [/family is rumoured/i, /^drakan$/i]];
/** The guard's answer depends on what he asks, and the wrong ones are right elsewhere. */
export const quizAnswer = (question: string, option: string) => QUIZ.some(([q, a]) => q.test(question) && a.test(option));

export type Step = 'start' | 'boatman' | 'boat' | 'bridge' | 'quiz' | 'hideout' | 'members' | 'weapons' | 'hound' | 'ask' | 'leave' | 'stranger';
/** Works on the journal without its struck-out lines, so only what is left to do shows. */
export function readJournal(text: string): Step | 'done' {
    text = text.replace(/\s+/g, ' ');
    const step = ([[/QUEST COMPLETE/i, 'done'], [/climbed out of the basement/i, 'stranger'], [/find a way up to the|through a secret wall/i, 'leave'], [/show me the way out/i, 'ask'], [/try and kill the hell hound/i, 'hound'],
        [/introduced myself to all the members|should try talking to Veliaf/i, 'weapons'], [/asked me to introduce myself|look for the members/i, 'members'], [/find the entrance/i, 'hideout'], [/asked me to answer some questions/i, 'quiz'], [/borrowed the boat/i, 'bridge'], [/I can use his boat/i, 'boat'],
        [/The weapons I need to collect|I have all the weapons|persuaded the boatman|hideout/i, 'boatman'], [/can start this quest/i, 'start']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), mory = morytania(bot, sdk), { me, held, slot, h } = q;
    const SEERS = { x: 2726, z: 3491 }, TEMPLE = { x: 3405, z: 3507 }, THANKS = /^ok,? thanks/i;
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0), go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const under = () => me().worldZ > 9700, chamber = () => under() && me().worldX > 3499 && me().worldZ > 9828, hollow = () => me().worldZ > 3375 && me().worldZ < 3458 && me().worldX > 3490, south = () => me().worldZ < 3458 && me().worldZ > 3200 && me().worldX > 3392;
    const read = () => q.journal(JOURNAL), hound = () => sdk.getNearbyNpcs().find(n => n.id === NPC.hound && n.hp !== 0), many = (id: number, n: number) => Array<number>(n).fill(id);
    const nailsShort = () => Math.max(0, Math.ceil((30 - count(ID.nails)) / 2)), armed = () => WEAPONS.every(([id, n]) => count(id) >= n), barsShort = () => WEAPONS.reduce((a, [id, n, , bars]) => a + Math.max(0, n - count(id)) * bars, nailsShort());

    /** The weapons, 30 nails and 6 planks, all made or found. */
    async function kit(): Promise<void> {
        if (armed() && count(ID.nails) >= 30 && count(ID.plank) >= 6 && held(ID.sickle)) return;
        const made: (number | [number, number])[] = [...WEAPONS.flatMap(([id, n]) => many(id, n)), [ID.nails, 30]];
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.pray(); await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(SEERS, [[ID.law, 6], [ID.air, 60], [ID.water, 5], [ID.hammer, 1]], [...made, ...many(ID.steel, 12)]);
        if (barsShort()) {
            await q.tele('falador');
            while (count(ID.steel) < barsShort()) {
                const had = count(ID.steel), n = Math.min(6, barsShort() - had, Math.floor((24 - made.filter(m => typeof m === 'number' && held(m)).length - had) / 3));
                if (n < 1) break;   // a full pack: the rest of the nails on the next round
                await q.pack({ x: WALKS.bank[3], z: WALKS.bank[4] }, [[ID.law, 6], [ID.air, 60], [ID.hammer, 1], [ID.iron, n], [ID.coal, 2 * n]], [...made, ...many(ID.steel, had)]);
                await go('furnace', 2);
                for (let i = 0; i < 12 && held(ID.iron); i++) { const c = count(ID.steel); await q.use(LOC.furnace, 'steel', () => count(ID.steel) > c, [], ID.iron); }
                if (count(ID.steel) <= had) throw new Error(`no steel: ${q.last()}`);
            }
            await go('anvil');
            const smith = async (what: string, ok: () => boolean) => {
                for (let i = 0; i < 20 && !ok(); i++) if (!(await bot.smithAtAnvil(what, { timeout: 10_000 })).success) { await bot.closeInterface(); await sdk.waitForTicks(2); }
                if (!ok()) throw new Error(`could not make a ${what}: ${q.last()}`);
            };
            for (const [id, n, name] of WEAPONS) await smith(name, () => count(id) >= n);
            await smith('steel nails', () => count(ID.nails) >= 30 || !held(ID.steel));
            await q.tele('camelot');
            if (count(ID.nails) < 30) return kit();
        }
        await q.pack(SEERS, [[ID.law, 8], [ID.air, 60], [ID.fire, 6], [ID.coins, 1000], [ID.hammer, 1], [ID.sickle, 1], [SHARK, 7]], [...made, [ID.pouch, 20], ID.emptyPouch, ...many(ID.plank, 6)]);
        if (count(ID.plank) >= 6) return;
        await go('planks');   // outside the outpost, along its north wall
        for (let i = 0; i < 60 && count(ID.plank) < 6; i++) { const g = sdk.getGroundItems().find(g => g.id === ID.plank); if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8); }
        if (count(ID.plank) < 6) throw new Error(`only ${count(ID.plank)} planks`);
    }
    async function toMorytania() { if (mory.there() || south()) return; if (!mory.below()) { await kit(); if (!q.near(TEMPLE, 120)) await q.tele('varrock'); } await mory.cross(true); }
    async function toSwamp() { if (south()) return; await toMorytania(); await go('swampGate'); await q.use(LOC.swampGate, 'the swamp gate', south, [/yes|enter/i]); }
    async function pouches(n: number) {
        while (count(ID.pouch) < n) {
            const had = count(ID.pouch); await mory.mushrooms(3, ID.sickle, 3);
            const p = slot(ID.pouch) ?? slot(ID.emptyPouch); if (!p) throw new Error('no druid pouch');
            await sdk.sendUseItem(p.slot, 1); await sdk.waitForTicks(3); await h.chat();
            if (count(ID.pouch) <= had) throw new Error(`the pouch won't fill: ${q.last()}`);
        }
    }
    async function toHollow() { if (hollow()) return; await toSwamp(); await go('cyreg'); await q.use(LOC.boat, 'the boat', hollow, [/pay ten gold/i]); await sdk.waitForTicks(4); await h.chat(); }
    /** Over the rotten bridge, a rung at a time, mending what is broken. */
    async function overBridge() {
        await toHollow(); if (me().worldZ > 3431) return;
        if (me().worldZ < 3427) { await go('tree'); await q.use(LOC.tree, 'the tree', () => me().worldZ >= 3427); }
        for (let i = 0; i < 30 && me().worldZ < 3430; i++) {
            const z = me().worldZ;
            const gone = (await sdk.scanNearbyLocs(4)).some(l => l.id === LOC.broken && l.z === z + 1);   // a rung that broke is another loc, and 1 mends it
            await sdk.sendInteractLoc(3502, z + 1, gone ? LOC.broken : LOC.rung, gone || i % 2 ? 1 : 5);   // on a whole one 5 mends, 1 walks on
            await sdk.waitForCondition(s => me().worldZ > z || s.dialog.isOpen, 5_000).catch(() => {}); await h.chat();
        }
        if (me().worldZ < 3430) throw new Error(`stuck on the bridge at ${h.pos()}: ${q.last()}`);
        await q.use(LOC.tree, 'the far tree', () => me().worldZ > 3431, [], undefined, 2);
    }
    async function toHideout() {
        if (chamber()) return;
        if (!under()) { await overBridge(); await go('doors'); await q.use(LOC.doors, 'the wooden doors', under); }
        await go('stalagmite'); await q.use(LOC.stalagmite, 'the stalagmite', chamber, [], undefined, 2);
    }

    await q.follow<Step>(async () => readJournal(await read()), {
        start: async () => {
            await toMorytania(); await go('inn', 2); const id = NPC.vanstrom.find(id => sdk.getNearbyNpcs().some(n => n.id === id)); if (!id) throw new Error('no Vanstrom in the inn');
            await q.talk(id, 'Vanstrom', [once(/why do they need help/i), /perhaps I could help/i, /yes, I'll do it/i]);
        },
        boatman: async () => {
            await toSwamp(); if (count(ID.pouch) < 8) await pouches(9); await go('cyreg');
            await q.talk(NPC.cyreg, 'Cyreg', [/they'll just die without/i, /resourceful enough/i, /deaths are on your head/i, /what kind of a man are you/i, /^give wooden planks/i, THANKS]);
        },
        boat: toHollow,
        bridge: overBridge,
        quiz: async () => {
            await overBridge(); await go('curpile', 2);
            const asked = () => { const d = sdk.getState()!.dialog; return `${d.text} ${(d.allComponents ?? []).map(c => c.text).join(' ')}`; };
            await q.talk(NPC.curpile, 'Curpile', [/come to help|weapons|friend/i, { test: (o: string) => quizAnswer(asked(), o) } as RegExp]); await sdk.waitForTicks(10);   // a wrong answer gets him knocked out
        },
        hideout: toHideout,
        members: async () => {
            await toHideout();
            if (/look for the/i.test(await read())) { await go('veliaf', 2); await q.talk(NPC.veliaf, 'Veliaf', [THANKS]); }
            for (const [who, id] of Object.entries(MEMBERS) as [keyof typeof MEMBERS, number][]) { await go(who, 2); await q.talk(id, who, [THANKS]); }
        },
        weapons: async () => {
            await toHideout(); await go('veliaf', 2); await q.talk(NPC.veliaf, 'Veliaf', [/I'll go get them/i, THANKS]);
            for (let i = 0; i < 60 && !hound(); i++) { await sdk.waitForTicks(3); if (sdk.getState()!.dialog.isOpen) await h.chat(); }
            if (hound()) await beatHound();
        },
        hound: async () => {   // it comes back to whoever squeezes in again
            if (!hound()) { if (chamber()) await out(); await toHideout(); await sdk.waitForCondition(() => !!hound(), 10_000); }
            await beatHound();
        },
        ask: async () => { await toHideout(); let asked = 0; await go('veliaf', 3); await q.talk(NPC.veliaf, 'Veliaf', [{ test: (o: string) => /how do I get out/i.test(o) && asked++ < 1 } as RegExp, THANKS]); },
        leave: async () => {
            if (!under()) await toHideout();
            if (chamber()) await out();
            const cellar = () => me().worldX < 3484 && me().worldZ > 9836;   // the wall lies along the north side of 9836
            if (!cellar()) { await go('wall', 0); await q.use(LOC.wall, 'the loose wall', cellar); }
            await go('ladder'); await q.use(LOC.ladder, 'the ladder', () => !under());
        },
        stranger: async () => { await toMorytania(); await go('inn', 2); const id = NPC.vanstrom.find(id => sdk.getNearbyNpcs().some(n => n.id === id)); if (!id) throw new Error('no stranger in the inn'); await q.talk(id, 'the stranger'); await sdk.waitForTicks(6); },
    });
    async function out() { await go('tunnel', 2); await q.use(LOC.tunnel, 'the way out', () => !chamber()); }
    async function beatHound() { await q.fight(NPC.hound, 'the hellhound', () => !hound()); await sdk.waitForTicks(12); await h.chat(); }
}, { timeout: 120 * 60_000 });
