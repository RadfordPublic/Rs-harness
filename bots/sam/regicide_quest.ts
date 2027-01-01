import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { router, spot as p, type Crossing, type Spot } from '../shared/route';
import { CAMP, IORWERTH, JOURNAL, TRAPS, WEST, inPit, intoTheWest, temple } from './regicide';
import { passing, safe } from './underground_pass';

// Regicide, from King Lathas' orders to the end. regicide.ts gets him the orders (and is what a clue needs).
// Two trips through Underground Pass: one for the book, coal tar and sulphur, then home to make the bomb, and one to fire it.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/regicide_quest.ts

const ITEM = {
    message: 3207, pendant: 3208, sulphur: 3209, limestone: 3211, quicklime: 3213, limeDust: 3214, sulphurDust: 3215, barrel: 3216, lid: 3218, bomb: 3219, tar: 3220, naphtha: 3221, mixed: 3223, cloth: 3224,
    rabbit: 3226, cooked: 3228, ball: 1759, wool: 1737, shears: 1735, coal: 453, pestle: 233, pot: 1931, pickaxe: 1275, coins: 995, law: 563, air: 556, water: 555, fire: 554,
};
const NPC = { tracker: 1199, guard: 1200, campGuard: 1203, lazyGuard: 1205, rabbit: 1192, sheep: 43 };
export const LOC = { over1: 3937, over2: 3938, over3: 3939, camp2: 3998, camp1: 3999, tripwire: 3921, log: 3931, prints: 3941, catapult: 3976, tar: 3975, sulphur: 3963, loom: 787, still: 4026, limestone: 4027, furnace: 2781, wheel: 2644 };
/** The still's window and its buttons. */
const STILL = { window: 4919, valveUp: 6174, tarUp: 6176, coal: 5061 };
export const AT = {
    tracker: p(2257, 3150), prints: p(2242, 3151), guard: p(2231, 3149), campGate: p(2188, 3171), inCamp: p(2188, 3168), catapult: p(2184, 3182), tar: p(2263, 3130), sulphur: p(2256, 3121), loom: p(2199, 3250), barrels: p(2205, 3257), rabbits: p(2234, 3169),
    varrock: p(3185, 3436), rocks: p(3372, 3498), furnace: p(2974, 3370), still: p(2926, 3211), range: p(2817, 3443), store: p(3212, 3247), sheep: p(3201, 3266), stairs: p(3207, 3210), arianwyn: p(2587, 3299),
};
/** Undergrowth, two tiles thick, walked through at its middle; the tracker teaches him how. */
const over = (id: number, x: number, z: number, axis: 'x' | 'z'): Crossing => axis === 'x' ? { id, x, z, a: p(x - 1, z + 1), b: p(x + 2, z + 1) } : { id, x, z, a: p(x + 1, z - 1), b: p(x + 1, z + 2) };
const BASE: Crossing[] = [...WEST, { id: LOC.log, x: 2197, z: 3237, a: p(2196, 3237), b: p(2202, 3237), oneWay: true }, { id: LOC.tripwire, x: 2215, z: 3154, a: p(2215, 3153), b: p(2215, 3156) }];
export const UNDERGROWTH = [
    over(LOC.over3, 2238, 3148, 'x'), over(LOC.over2, 2235, 3148, 'x'), over(LOC.over1, 2232, 3148, 'x'), over(LOC.over3, 2216, 3161, 'z'), over(LOC.over2, 2216, 3164, 'z'), over(LOC.over3, 2216, 3167, 'z'), over(LOC.camp2, 2187, 3169, 'z'),
];
const land = (s: Spot) => !s.l && s.x >= 2160 && s.x < 2368 && s.z >= 3100 && s.z < 3264;
const open = (s: Spot) => safe(s) || temple(s) || (land(s) && !inPit(s) && !TRAPS.includes(`${s.x},${s.z}`));
export const before = router(BASE, open), after = router([...BASE, ...UNDERGROWTH], open);
/** Once the quest is done the Arandar gate lets him in, on foot from Ardougne and round Underground Pass. For the clues: the gate, a log, four squeezes, and the spring traps by two dig spots. */
export const ARANDAR = p(2385, 3335);
export const ELVES: Crossing[] = [
    { id: 3945, x: 2384, z: 3334, a: ARANDAR, b: p(2385, 3333), oneWay: true }, { id: 3933, x: 2290, z: 3238, a: p(2290, 3239), b: p(2290, 3232), oneWay: true }, { id: LOC.tripwire, x: 2294, z: 3243, a: p(2294, 3245), b: p(2294, 3242) },
    over(LOC.over2, 2302, 3223, 'z'), over(LOC.over3, 2302, 3220, 'z'), over(LOC.over2, 2302, 3217, 'z'), over(LOC.over1, 2302, 3214, 'z'),
    { id: 3922, x: 2181, z: 3209, a: p(2181, 3212), b: p(2181, 3208) }, { id: 3922, x: 2200, z: 3169, a: p(2199, 3169), b: p(2202, 3169) },
];
const SPRUNG = ['2294,3243', '2294,3244', '2295,3243', '2295,3214', '2295,3215', '2181,3210', '2181,3211'];
export const elves = router([...BASE, ...UNDERGROWTH, ...ELVES], s => !s.l && s.x >= 2160 && s.x < 2396 && s.z >= 3100 && s.z < 3337 && !inPit(s) && ![...TRAPS, ...SPRUNG].includes(`${s.x},${s.z}`));

export type Step = 'scouts' | 'iorwerth' | 'tracker' | 'prints' | 'signs' | 'guard' | 'camp' | 'book' | 'bomb' | 'report' | 'arianwyn' | 'king';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [   // latest first: the older lines stay on the page
        [/QUEST COMPLETE/, 'done'], [/I met an elf who showed me the truth/i, 'king'], [/mentioned a pass over the mountains/i, 'arianwyn'], [/catapult provided a great way/i, 'report'],
        [/has given me a book/i, 'bomb'], [/found the camp of King Tyras/i, 'book'], [/encountered a soldier/i, 'camp'], [/told me of signs to look for/i, 'guard'], [/found some tracks/i, 'signs'],
        [/search the west side/i, 'prints'], [/offered the help of one of his trackers/i, 'tracker'], [/elvish scout party/i, 'iorwerth'], [/King Lathas has asked me/i, 'scouts'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`run regicide.ts first, or the journal says something new: ${text.slice(0, 400)}`);
    return step;
}
const PAST_TRACKER: (Step | 'done')[] = ['guard', 'camp', 'book', 'bomb', 'report', 'arianwyn', 'king'];
/** Ticks at which coal goes in: two at once, then one every four. This keeps the heat in the green whatever the still's phase (regicide_quest.test.ts). */
export const COAL = [0, 1, 5, 9, 13, 17, 21, 25, 29, 33];

const main = () => runScript(async ({ bot, sdk }) => {
    let now: Step | 'done' = 'scouts';
    const base = questing(bot, sdk), q = passing(bot, sdk, (a, b) => (PAST_TRACKER.includes(now) ? after : before)(a, b));
    const { h, near, slot, held, use, talk, mix, go } = base, { travel, room } = q;
    const many = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const inTheWest = () => after(q.here(), CAMP) !== null;
    const iorwerth = async () => { await travel(CAMP, 'Lord Iorwerth', 3); await room(2); await talk(IORWERTH, 'Lord Iorwerth'); };
    const tracker = async () => { await travel(AT.tracker, 'the tracker', 3); await talk(NPC.tracker, 'the tracker'); };

    /** Four balls of wool, for the fuse. */
    async function wool() {
        if (!base.near(AT.varrock, 150)) await base.tele('varrock');   // the quest before may leave him across the Salve, where no road leads out
        await base.pack(AT.varrock, [[ITEM.coins, 200], [ITEM.law, 3], [ITEM.air, 13], [ITEM.fire, 1], [557, 1]], [[ITEM.ball, 4]]);
        const spun = many(ITEM.ball), need = 4 - spun;
        if (need > 0) {
            await base.tele('lumbridge');
            await base.buy(ITEM.shears, 1, AT.store, /shop (keeper|assistant)/i, /^shears$/i);
            for (let i = 0; i < 20 && many(ITEM.wool) < need; i++) {
                await go(AT.sheep, 'the sheep', 6);
                const had = many(ITEM.wool), sheep = sdk.getNearbyNpcs().filter(n => n.id === NPC.sheep).sort((a, b) => a.distance - b.distance)[0];
                if (sheep) await bot.useItemOnNpc(slot(ITEM.shears)!, sheep);
                await sdk.waitForCondition(() => many(ITEM.wool) > had, 5_000).catch(() => {});
            }
            await go(AT.stairs, 'the castle stairs'); await h.climb('up', /^staircase$/i);
            await bot.walkTo(3209, 3213, 0);   // the wheel only works from its north side
            for (let n = spun + 1; n <= 4; n++) await use(LOC.wheel, 'the spinning wheel', () => many(ITEM.ball) >= n, [], ITEM.wool);
            await h.climb('down', /^staircase$/i);
        }
        await base.tele('camelot');
        await base.pack(p(2726, 3491), []);   // the Pass packs out of the bank
    }
    /** Into the elf lands with what the first trip needs. */
    async function west() {
        if (land(q.here())) return;   // intoTheWest does not know the undergrowth, and would send him home from behind it
        if (!inTheWest()) await wool();
        await intoTheWest(q, [[ITEM.ball, 4], [ITEM.fire, 1]]);
    }
    /** Cloth, two barrels of tar (one spare, in case the still overheats), sulphur and a rabbit. */
    async function gather() {
        await room(4);
        if (!held(ITEM.cloth)) { await travel(AT.loom, 'the loom', 1); await use(LOC.loom, 'the loom', () => held(ITEM.cloth), [], ITEM.ball); }
        for (let i = 0; i < 20 && many(ITEM.barrel) + many(ITEM.tar) < 2; i++) {
            await travel(AT.barrels, 'the barrels', 3);
            const g = sdk.getGroundItems().find(g => g.id === ITEM.barrel);
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8);
        }
        for (let i = 0; i < 40 && !held(ITEM.rabbit); i++) {
            await travel(AT.rabbits, 'the rabbits', 6);
            const g = sdk.getGroundItems().find(g => g.id === ITEM.rabbit), n = sdk.getNearbyNpcs().filter(n => n.id === NPC.rabbit && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
            if (g) await bot.pickupItem(g); else if (n) await bot.attack(n);
            await sdk.waitForCondition(() => held(ITEM.rabbit), 3_000).catch(() => {});
        }
        if (!held(ITEM.rabbit)) throw new Error('no rabbit');
        await travel(AT.sulphur, 'the sulphur', 2); await room(1); await use(LOC.sulphur, 'the sulphur', () => held(ITEM.sulphur));
        await travel(AT.tar, 'the tar', 2);
        while (held(ITEM.barrel)) { const n = many(ITEM.tar); await use(LOC.tar, 'the coal tar', () => many(ITEM.tar) > n, [], ITEM.barrel); }
    }
    /** Coal tar into naphtha: valve half open, tar full on, and coal by the clock. */
    async function distil() {
        await go(AT.still, 'the still', 3);
        const open = () => { const i = sdk.getState()!.interface; return i.isOpen && i.interfaceId === STILL.window; };
        await use(LOC.still, 'the still', open, [], ITEM.tar);
        for (const b of [STILL.valveUp, STILL.tarUp, STILL.tarUp]) { await sdk.sendClickComponent(b); await sdk.waitForTicks(1); }
        const start = sdk.getState()!.tick;
        for (const t of COAL) { await sdk.waitForCondition(s => s.tick >= start + t, 5_000); await sdk.sendClickComponent(STILL.coal); }
        await sdk.waitForTicks(6);
        await bot.closeInterface();
        await sdk.waitForCondition(() => held(ITEM.naphtha), 4_000).catch(() => {});
        console.log(`the still: ${held(ITEM.naphtha) ? 'naphtha' : 'nothing'}, ${many(ITEM.coal)} coal left`);
    }
    /** At home: out of the bank whatever is there already, and the rest of the bomb. */
    async function make() {
        await base.tele('varrock');
        await base.pack(AT.varrock, [[ITEM.pickaxe, 1], [ITEM.law, 2], [ITEM.air, 8], [ITEM.water, 1], [ITEM.pestle, 1], [ITEM.pot, 1], [ITEM.coal, 14]],
            [ITEM.bomb, ITEM.lid, ITEM.mixed, ITEM.naphtha, [ITEM.tar, 2], ITEM.sulphur, ITEM.sulphurDust, ITEM.cloth, ITEM.limestone, ITEM.quicklime, ITEM.limeDust, ITEM.rabbit, ITEM.cooked]);
        const past = (...ids: number[]) => [...ids, ITEM.bomb].some(held);
        if (!past(ITEM.lid, ITEM.mixed, ITEM.naphtha, ITEM.tar)) throw new Error('no coal tar: it only comes from the elf lands');
        if (!past(ITEM.lid, ITEM.mixed, ITEM.limeDust, ITEM.quicklime, ITEM.limestone)) { await go(AT.rocks, 'the limestone', 3); await use(LOC.limestone, 'the limestone', () => held(ITEM.limestone)); }
        await base.tele('falador');
        if (!past(ITEM.lid, ITEM.mixed, ITEM.limeDust, ITEM.quicklime)) { await go(AT.furnace, 'the furnace', 2); await use(LOC.furnace, 'the furnace', () => held(ITEM.quicklime), [], ITEM.limestone); }
        if (!past(ITEM.lid, ITEM.mixed, ITEM.limeDust)) await mix(ITEM.pestle, ITEM.quicklime, ITEM.limeDust);
        if (!past(ITEM.lid, ITEM.sulphurDust)) await mix(ITEM.pestle, ITEM.sulphur, ITEM.sulphurDust);
        while (!past(ITEM.lid, ITEM.mixed, ITEM.naphtha)) {
            if (!held(ITEM.tar)) throw new Error('the still ate all the tar');
            if (many(ITEM.coal) < COAL.length) { await go(p(2946, 3369), 'the bank', 3); if (!(await bot.openBank()).success) throw new Error("the bank won't open"); await base.take(ITEM.coal, COAL.length); await bot.closeBank(); }
            await distil();
        }
        if (!past(ITEM.lid, ITEM.mixed)) await mix(ITEM.limeDust, ITEM.naphtha, ITEM.mixed);
        if (!past(ITEM.lid)) await mix(ITEM.sulphurDust, ITEM.mixed, ITEM.lid);
        if (!past()) await mix(ITEM.cloth, ITEM.lid, ITEM.bomb);
        console.log('the bomb is made');
        await base.tele('camelot');
    }
    async function bomb() {
        if (!held(ITEM.bomb) && inTheWest()) await gather();
        if (!held(ITEM.bomb)) await make();
        if (!inTheWest()) {
            if (!held(ITEM.cooked)) { await go(AT.range, 'the range', 2); const range = (await sdk.scanNearbyLocs(6)).find(l => /^range$/i.test(l.name)); if (!range) throw new Error('no range'); await use(range.id, 'the range', () => held(ITEM.cooked), [], ITEM.rabbit); }
            await intoTheWest(q, [[ITEM.bomb, 1], [ITEM.cooked, 1]]);
        }
        await travel(AT.catapult, 'the catapult', 3);
        for (let i = 0; i < 8 && held(ITEM.cooked); i++) {   // a full guard looks the other way until he goes through the undergrowth again
            const n = sdk.getNearbyNpcs().find(n => n.id === NPC.lazyGuard);
            if (n) await sdk.sendUseItemOnNpc(slot(ITEM.cooked)!.slot, n.index);
            await base.listen(() => !held(ITEM.cooked));
        }
        await base.listen(() => false);
        await use(LOC.catapult, 'the catapult', () => !held(ITEM.bomb), [], ITEM.bomb);
        await sdk.waitForTicks(20); await sdk.waitForCondition(() => near(AT.catapult, 8), 60_000); await sdk.waitForTicks(8);   // he watches it land
    }

    const steps: Record<Step, () => Promise<unknown>> = {
        scouts: async () => { await west(); await travel(p(2312, 3216), 'the forest', 3); for (let i = 0; i < 6 && readJournal(await base.journal(JOURNAL)) === 'scouts'; i++) { await sdk.waitForCondition(s => s.dialog.isOpen, 25_000).catch(() => {}); await base.listen(() => false); } },
        iorwerth: async () => { await west(); await iorwerth(); },
        tracker: async () => {
            await west();
            if (!held(ITEM.pendant)) { await tracker(); await iorwerth(); }   // he wants proof, and Iorwerth only gives it once he has asked
            await tracker();
        },
        prints: async () => { await west(); await travel(AT.prints, 'the tracks', 1); await use(LOC.prints, 'the tracks', () => /impassable woodland/i.test(h.messages().slice(-5).join(' '))); },
        signs: async () => { await west(); await tracker(); },
        guard: async () => {
            await west();
            const there = (id: number) => sdk.getNearbyNpcs().some(n => n.id === id && n.hp !== 0);
            const beat = async (id: number) => { let seen = false; await base.fight(id, "Tyras' guard", () => { const n = there(id); seen ||= n; return seen && !n; }); };
            await travel(AT.guard, 'the undergrowth', 0);
            await sdk.waitForCondition(() => there(NPC.guard), 8_000).catch(() => {});
            if (there(NPC.guard)) return beat(NPC.guard);
            await travel(AT.campGate, 'the camp', 0);   // the first one only comes once; the one at the camp will do
            await sdk.sendInteractLoc(2187, 3169, LOC.camp2, 1);
            await sdk.waitForCondition(() => there(NPC.campGuard), 8_000).catch(() => {});
            await beat(NPC.campGuard);
        },
        camp: async () => { await west(); await travel(AT.inCamp, 'the camp', 0); await base.listen(() => false); },
        book: async () => { await west(); await iorwerth(); },
        bomb,
        report: async () => { await west(); await iorwerth(); },
        arianwyn: async () => {
            if (inTheWest()) await base.tele('camelot');
            await go(AT.arianwyn, 'the castle garden', 2);
            for (let i = 0; i < 25 && readJournal(await base.journal(JOURNAL)) === 'arianwyn'; i++) { await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {}); await base.listen(() => false); await bot.closeInterface(); }
        },
        king: async () => { await q.seeKing(); await sdk.waitForTicks(5); },
    };
    await base.follow(async () => now = readJournal(await base.journal(JOURNAL)), steps);
}, { timeout: 180 * 60_000 });

if (import.meta.main) await main();
