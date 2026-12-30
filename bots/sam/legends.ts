import { runScript } from '../../sdk/runner';
import { isTileWalkable } from '../../sdk/pathfinding';
import { Spells } from '../../sdk/spells';
import type { Pt } from '../shared/lib';
import { once, questing } from '../shared/quest';
import { router, spot as p, type Crossing, type Hop, type Spot } from '../shared/route';
import { DOCKS, sail } from '../shared/ship';
import { JUNGLE_STRIP, UNDERGROWTH, cutThrough } from './clue';
import { KIT } from './legends_kit';

// Legends' Quest from the map to the last training session. legends_start.ts gets him the map, legends_kit.ts the rest. Each step comes from the journal, so it can be stopped and run again.
// He kills Viyeldi for the spirit: that costs three more fights at the end, but saves a second way down.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/legends.ts
const JOURNAL = 7366;
const ITEM = {
    map: 714, mapDone: 715, roarer: 716, bowl: 721, blessed: 722, water: 726, reed: 727, book: 730, seeds: 735, sprouts: 736, mixture: 738, potion: 739, hat: 740, chunk: 741, hunk: 742, lump: 743, heart: 744, glowing: 745, dagger: 746, dagged: 747,
    totem: 749, gilded: 750, machete: 975, axe: 1359, pickaxe: 1275, hammer: 2347, rope: 954, vial: 227, shark: 385, prayer: 141, coins: 995, law: 563, air: 556, runewater: 555, soul: 566, mind: 558, earth: 557,
};
/** Things he only has while the quest is on: they come along whatever the step is. */
const CARRY: (number | [number, number])[] = [ITEM.map, ITEM.mapDone, ITEM.roarer, ITEM.bowl, ITEM.blessed, ITEM.water, [ITEM.seeds, 9], [ITEM.sprouts, 9], ITEM.potion, ITEM.chunk, ITEM.hunk, ITEM.lump, ITEM.heart, ITEM.glowing, ITEM.dagger, ITEM.dagged, ITEM.totem, ITEM.gilded];
const NPC = { foresters: [401, 402], gujuo: 928, ungadulu: 929, demon: 934, viyeldi: 935, tojalon: 936, senay: 937, devere: 938, boulder: 939, zekin: 940, radimus: 400 };
const LOC = { rocks: 2902, out: 2903, reeds: 2944, pool: 2942, spring: 2941, soil: 2956, sapling: 2946, adult: 2948, felled: 2950, trimmed: 2952, pole: 2954, evil: 2936, anvil: 2783, furnace: 2966, eye: 2965, recess: 2969, guild: 2897 };
const LOGS = 1511;
export const AT = {
    aemad: { x: 2613, z: 3293 }, seers: { x: 2726, z: 3491 }, anvil: { x: 2713, z: 3494 }, forester: { x: 2818, z: 2942 }, west: p(2799, 2914), middle: p(2836, 2914), east: p(2889, 2915), rocks: p(2779, 2934), pool: p(2836, 2914), evil: p(2792, 2907), soil: p(2777, 2915),
    mouth: p(2773, 9341), shaman: p(2791, 9328), gems: p(2765, 9296), top: p(2377, 4712), hat: p(2379, 4713), furnace: p(2425, 4725), eye: p(2411, 4717), recess: p(2421, 4692), boulder: p(2389, 4689), gate: { x: 2728, z: 3347 }, radimus: { x: 2725, z: 3368 }, hall: { x: 2728, z: 3372 },
};
/** The rocks the gems belong over. */
export const GEMS: [number, Spot][] = [[KIT.opal, p(2764, 9309)], [KIT.jade, p(2771, 9303)], [KIT.topaz, p(2772, 9295)], [KIT.sapphire, p(2781, 9291)], [KIT.diamond, p(2774, 9287)], [KIT.ruby, p(2767, 9289)], [KIT.emerald, p(2757, 9297)]];
const ORB_GATE = 2930, MARKED = 2927, WINCH = 2934, FIRE = 2908;
type Way = Crossing & { op?: number };
const both = (id: number, x: number, z: number, a: Spot, b: Spot, op = 1): Way => ({ id, x, z, a, b, op });
const oneWay = (id: number, x: number, z: number, a: Spot, b: Spot, op = 1): Way => ({ id, x, z, a, b, op, oneWay: true });
/** Every obstacle in the shaman's caves and in Viyeldi's below them. */
export const WAYS: Way[] = [
    both(FIRE, 2790, 9333, p(2790, 9334), p(2790, 9332)),
    oneWay(2911, 2795, 9339, p(2795, 9338), p(2800, 9340), 2), oneWay(2918, 2799, 9341, p(2800, 9340), p(2795, 9338), 2),
    both(2912, 2810, 9332, p(2810, 9333), p(2810, 9330), 2),
    both(2919, 2809, 9327, p(2809, 9329), p(2809, 9326)), both(2920, 2809, 9323, p(2809, 9325), p(2809, 9322)), both(2921, 2809, 9319, p(2809, 9321), p(2809, 9318)),
    both(2922, 2810, 9314, p(2810, 9315), p(2810, 9312)),
    both(2926, 2789, 9295, p(2790, 9295), p(2789, 9296), 2),
    oneWay(MARKED, 2779, 9305, p(2780, 9306), p(2774, 9301)), oneWay(MARKED, 2776, 9303, p(2774, 9301), p(2780, 9306)),
    oneWay(ORB_GATE, 2762, 9313, p(2763, 9311), p(2763, 9320)), oneWay(ORB_GATE, 2762, 9317, p(2763, 9320), p(2763, 9312)),
    oneWay(WINCH, 2759, 9329, p(2760, 9328), p(2377, 4712)), oneWay(2958, 2377, 4711, p(2377, 4712), p(2760, 9328)),
    both(2959, 2377, 4717, p(2378, 4717), p(2376, 4717)), both(2960, 2377, 4728, p(2377, 4727), p(2378, 4728)), both(2961, 2382, 4729, p(2382, 4730), p(2382, 4728)),
    both(2962, 2387, 4728, p(2387, 4727), p(2388, 4728)), both(2963, 2390, 4724, p(2390, 4725), p(2390, 4723)), both(2964, 2390, 4718, p(2390, 4719), p(2390, 4717)),
    both(2971, 2421, 4690, p(2421, 4691), p(2421, 4690)),
];
const shaman = (s: Pt) => s.x >= 2752 && s.x < 2816 && s.z >= 9280 && s.z < 9344, below = (s: Pt) => s.x >= 2368 && s.x < 2432 && s.z >= 4672 && s.z < 4736;
export const jungle = (s: Pt) => s.x >= 2757 && s.x < 2976 && s.z >= 2882 && s.z <= UNDERGROWTH.south;
/** The walking map takes the two double gates for doors that just open. */
const gates = (s: Pt) => (s.x === 2809 || s.x === 2810) && [9331, 9332, 9313, 9314].includes(s.z);
export const caves = router(WAYS, s => (shaman(s) && !gates(s)) || below(s));
/** The tile next to a gem rock, which he can't stand on himself. */
export const beside = (r: Spot): Spot => [p(r.x + 1, r.z), p(r.x - 1, r.z), p(r.x, r.z + 1), p(r.x, r.z - 1)].find(s => caves(AT.gems, s)?.length === 0)!;

export type Step = 'map' | 'forester' | 'gujuo' | 'shaman' | 'flames' | 'bowl' | 'demon' | 'seeds' | 'dry' | 'ask' | 'heart' | 'spirit' | 'water' | 'plant' | 'pole' | 'gift' | 'hand in' | 'train';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [   // furthest first: older lines stay on the page
        [/QUEST COMPLETE/, 'done'], [/handed the totem pole and map over to Radimus/i, 'train'], [/gave me a fine gilded totem/i, 'hand in'], [/Perhaps Gujuo can call his people|I don't have a totem pole/i, 'gift'],
        [/got a Yommi tree totem pole|need to replace the evil totem|have to defeat the demon Nezikchened/i, 'pole'], [/can now try to grow a Yommi tree/i, 'plant'], [/sacred water in order to grow a Yommi tree and make it/i, 'water'],
        [/find a way to get some sacred water|sacred water and collect some so I can/i, 'spirit'], [/able to access the Viyeldi Caves|dragon heart|Snake weed|made a bravery potion/i, 'heart'],
        [/more sacred water in order for/i, 'ask'], [/germinated Yommi tree seeds\W+I just need/i, 'dry'], [/then slew the demon/i, 'seeds'], [/it may help me to get closer|need to release Ungadulu/i, 'demon'],
        [/Gujuo mentioned a blessed vessel|I have a (blessed )?golden bowl/i, 'bowl'], [/is acting weird/i, 'flames'], [/Yommi tree seeds from Ungadulu|by releasing a Shaman/i, 'shaman'],
        [/I've met '?Gujuo|bullroarer which may attract/i, 'gujuo'], [/make friends with a native/i, 'forester'], [/To map the Kharazi Jungle/i, 'map'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`the journal says something new: ${text.slice(0, 500)}`);
    return step;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, talk, mix, listen, tele } = q;
    const here = () => p(me().worldX, me().worldZ), inCaves = () => shaman(here()) || below(here()), inside = () => jungle(here()) || inCaves();
    const npc = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
    const heard = (re: RegExp) => h.messages().slice(-14).some(m => re.test(m));
    const YES = [/^yes\b/i];

    // ---- Getting about ----
    /** The band of jungle around the Kharazi, either way. Going north it is the same search on a mirrored map. */
    async function undergrowth(south: boolean) {
        const s = south ? 1 : -1, end = south ? UNDERGROWTH.south : -UNDERGROWTH.north.z, past = () => s * here().z <= end;
        for (let i = 0; i < 160 && !past(); i++) {
            await q.eat();
            const at = here(), locs = (await sdk.scanNearbyLocs(15)).filter(l => UNDERGROWTH.plants.includes(l.id));
            const to = cutThrough({ x: at.x, z: s * at.z }, new Set(locs.map(l => `${l.x},${s * l.z}`)), (x, z) => isTileWalkable(0, x, s * z), end);
            if (!to) throw new Error(`no way through the undergrowth from ${h.pos()}`);
            const l = locs.find(l => l.x === to.x && l.z === s * to.z);
            if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1); else await sdk.sendWalk(to.x, s * to.z);
            await sdk.waitForCondition(() => here().x !== at.x || here().z !== at.z, 9_000).catch(() => {});
        }
        if (!past()) throw new Error(`stuck in the undergrowth at ${h.pos()}: ${q.last()}`);
    }
    /** Packs at Seers' and goes to the Kharazi, unless he is there with everything. */
    async function ready(need: [number, number][], maybe: (number | [number, number])[] = [], sharks = 10) {
        const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
        if (inside() && need.every(([id, n]) => count(id) >= n)) return;
        await home();
        await q.pack(AT.seers, [[ITEM.coins, 200], [ITEM.law, 1], [ITEM.air, 5], [ITEM.machete, 1], [ITEM.axe, 1], ...need], [...CARRY.filter(c => !need.some(([id]) => id === (typeof c === 'number' ? c : c[0]))), ...maybe, [ITEM.shark, sharks]]);
        for (let i = 0; i < 4 && sdk.getInventory().length > 25 && sdk.getInventory().filter(x => x.id === ITEM.shark).length > 4; i++) { await sdk.sendDropItem(slot(ITEM.shark)!.slot); await sdk.waitForTicks(2); }   // room for what he finds on the way
        await q.dress(); await q.pray();
        if (maybe.includes(ITEM.rope) && !held(ITEM.rope)) await q.buy(ITEM.rope, 1, AT.aemad, /^aemad$/i, /^rope$/i);
        await go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne);
        await go(JUNGLE_STRIP, 'the jungle', 1); await sdk.sendWalk(2768, 3145); await sdk.waitForTicks(4);
        await go(UNDERGROWTH.north, 'the undergrowth', 1); await undergrowth(true);
    }
    async function home() { if (!q.near(AT.seers, 60)) await tele('camelot'); }
    /** The gate only opens to a spell with an orb in it, the marked wall to five runes in a row, and the winch wants a rope. */
    async function cross({ via, from, to }: Hop) {
        const w = via as Way, there = () => {   // a slip on the rocks can drop him further on than the other side
            if (here().x === from.x && here().z === from.z) return false;
            const left = caves(here(), to);
            return !!left && (!left.length || caves(here(), from)?.length !== 0);
        };
        await go(from, `the way at ${w.x},${w.z}`, 1);
        if (w.id === ORB_GATE && from.z < 9315) {
            for (let i = 0; i < 4 && !there(); i++) { if (!held(KIT.orb)) throw new Error('no orb for the gate'); await sdk.sendSpellOnLoc(w.x, w.z, w.id, Spells.CHARGE_WATER_ORB); await listen(there); }
        } else if (w.id === MARKED && from.x === 2780) {
            await sdk.sendInteractLoc(w.x, w.z, w.id, 1); await listen(there, YES);
            for (const id of [ITEM.soul, ITEM.mind, ITEM.earth, ITEM.law, ITEM.law]) if (!there() && held(id)) { await sdk.sendUseItemOnLoc(slot(id)!.slot, w.x, w.z, w.id); await listen(there, YES); await sdk.waitForTicks(2); }
        } else if (w.id === WINCH) {
            if (held(ITEM.potion)) for (let i = 0; i < 4 && held(ITEM.potion); i++) { await sdk.sendUseItem(slot(ITEM.potion)!.slot); await listen(() => !held(ITEM.potion), YES); }
            if (held(ITEM.rope)) await sdk.sendUseItemOnLoc(slot(ITEM.rope)!.slot, w.x, w.z, WINCH); else await sdk.sendInteractLoc(w.x, w.z, WINCH, 1);
            await listen(() => false);
            for (let i = 0; i < 4 && !there(); i++) { await sdk.sendInteractLoc(w.x, w.z, WINCH + 1, 1); await listen(there, YES); }
        } else if (w.id === FIRE && held(ITEM.water) && from.z > 9333) {
            await sdk.sendUseItemOnLoc(slot(ITEM.water)!.slot, w.x, w.z, w.id); await listen(there);   // before the first demon only pure water lets him through
        }
        for (let i = 0; i < 12 && !there(); i++) { await q.eat(); await sdk.sendInteractLoc(w.x, w.z, w.id, w.op ?? 1); await listen(there, YES); await sdk.waitForTicks(2); }
        if (!there()) throw new Error(`stuck: the way at ${w.x},${w.z} from ${h.pos()}: ${q.last()}`);
        await h.chat(); await sdk.waitForTicks(1);
    }
    async function travel(to: Spot, what: string, d = 1) {
        if (jungle(here())) await enter();
        for (let i = 0; i < 40; i++) {
            await q.eat();
            const way = caves(here(), to);
            if (!way) throw new Error(`no way to ${what} from ${h.pos()}`);
            if (!way.length) return go(to, what, d);
            await cross(way[0]!);
        }
        throw new Error(`could not get to ${what} from ${h.pos()}`);
    }
    async function enter() {
        await go(AT.rocks, 'the rocks', 1);
        for (let i = 0; i < 8 && !inCaves(); i++) { await q.eat(); await use(LOC.rocks, 'the crevice', inCaves, YES).catch(e => { if (i === 7) throw e; }); }
    }
    async function leave() {
        if (!inCaves()) return;
        await travel(AT.mouth, 'the way out'); await use(LOC.out, 'the way out', () => !inCaves());
    }

    // ---- People ----
    /** Swings the bullroarer until Gujuo turns up, and talks to him. */
    async function gujuo(answers: RegExp[], ok: () => boolean = () => true) {
        await leave();
        for (let i = 0; i < 12; i++) {
            if (!npc(NPC.gujuo)) { await sdk.sendUseItem(slot(ITEM.roarer)!.slot); await sdk.waitForCondition(() => !!npc(NPC.gujuo), 9_000).catch(() => {}); continue; }
            await talk(NPC.gujuo, 'Gujuo', answers); await listen(() => false, answers);
            if (ok()) return;
        }
        throw new Error(`Gujuo is no help: ${q.last()}`);
    }
    /** A demon or one of its warriors: protection from melee as long as his prayer lasts, and home before it goes wrong. */
    async function battle(id: number | number[], what: string, won: () => boolean) {
        const foes = [id].flat(), foe = () => foes.some(f => !!npc(f));
        const sip = async () => { const d = sdk.getInventory().find(i => /^prayer potion/i.test(i.name)); if (d && sdk.getSkill('Prayer')!.level < 15) { await sdk.sendUseItem(d.slot); await sdk.waitForTicks(3); } };
        const guard = async () => { await sip(); if (sdk.getSkill('Prayer')!.level > 0 && !sdk.isPrayerActive('protect_from_melee')) await sdk.sendTogglePrayer('protect_from_melee'); };
        try {
            await sdk.waitForCondition(foe, 10_000).catch(() => {});
            for (let i = 0; i < 200 && !won(); i++) {
                await q.eat(60); await guard();
                const n = sdk.getNearbyNpcs().filter(n => foes.includes(n.id) && n.hp !== 0 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
                if (n && me().combat.targetIndex !== n.index) await bot.attack(n);
                await sdk.waitForCondition(() => won() || me().hp < 60, 3_000).catch(() => {});
                if (sdk.getState()!.dialog.isOpen) await h.chat();
            }
            if (!won()) throw new Error(`could not beat ${what}: ${q.last()}`);
            console.log(`beat ${what}, hp ${me().hp}`);
        } catch (e) { if (!q.dead()) await tele('camelot'); throw e; }
        finally { await bot.deactivateAllPrayers(); }
    }

    // ---- Things ----
    /** The blessed bowl out of the jungle pool, with a reed to suck the water through. */
    async function fill(ok = () => held(ITEM.water)) {
        await leave(); await go(AT.pool, 'the sacred pool', 1);
        for (const l of sdk.getInventory().filter(i => i.id === LOGS)) { await sdk.sendDropItem(l.slot); await sdk.waitForTicks(1); }   // the undergrowth's logs fill the pack
        if (!held(ITEM.reed)) await use(LOC.reeds, 'the reeds', () => held(ITEM.reed), [], ITEM.machete);
        await sdk.sendUseItemOnLoc(slot(ITEM.reed)!.slot, 2837, 2915, LOC.pool); await listen(ok);
    }
    async function bindingBook() {
        if (held(ITEM.book)) return;
        for (const [gem, at] of GEMS) if (held(gem)) {
            await travel(beside(at), 'the rock for a gem', 0);
            for (let i = 0; i < 4 && held(gem); i++) { await sdk.sendUseItemOnLoc(slot(gem)!.slot, at.x, at.z, 2928); await sdk.waitForCondition(() => !held(gem), 5_000).catch(() => {}); }
            if (held(gem)) throw new Error(`the gem won't go on its rock: ${q.last()}`);
        }
        await sdk.waitForTicks(20);   // he is thrown to the middle of the room and lights fly about
        await travel(AT.gems, 'the book', 3); await q.pickUp(ITEM.book, AT.gems, 'the Book of Binding', 3);
    }
    const seedsAgain = async () => { await travel(AT.shaman, 'Ungadulu', 2); await talk(NPC.ungadulu, 'Ungadulu', [/need (to collect some|more) Yommi/i, /^ok, thanks/i]); };
    const CAVE: [number, number][] = [[ITEM.pickaxe, 1], [KIT.lockpick, 1]];
    const JUNGLE: [number, number][] = [[ITEM.roarer, 1]];

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        async map() {
            await ready([[ITEM.map, 1], [KIT.papyrus, 3], [KIT.charcoal, 3]], [[KIT.papyrus, 1], [KIT.charcoal, 1]]);
            for (const [at, what] of [[AT.west, 'the west'], [AT.middle, 'the middle'], [AT.east, 'the east']] as const) {
                if (held(ITEM.mapDone)) break;
                await go(at, what, 2);
                const drawn = () => heard(/already completed this part/i) || held(ITEM.mapDone), left = () => sdk.getInventory().filter(i => i.id === KIT.papyrus).length;
                for (let i = 0, had = left(); i < 3 && !drawn() && (i === 0 || left() < had); i++) { had = left(); await sdk.sendUseItem(slot(ITEM.map)!.slot, 2); await listen(() => false); }
            }
        },
        async forester() {
            if (!held(ITEM.mapDone) || !q.near(AT.forester, 130)) await ready([[ITEM.mapDone, 1]]);   // half-way through the undergrowth counts as neither inside nor out
            await undergrowth(false); await go(AT.forester, 'the foresters', 3);
            for (let i = 0; i < 6 && !held(ITEM.roarer); i++) {
                const f = sdk.getNearbyNpcs().filter(n => NPC.foresters.includes(n.id)).sort((a, b) => a.distance - b.distance)[0];
                if (!f) throw new Error('no forester');
                await sdk.sendUseItemOnNpc(slot(ITEM.mapDone)!.slot, f.index); await listen(() => held(ITEM.roarer), [/go ahead make a copy/i]);
            }
            await h.chat(); await undergrowth(true);
        },
        async gujuo() { await ready(JUNGLE); await gujuo([/attract the attention/i, /friendly relations/i, /get your people together/i, /what can we do instead/i, /how do we make the totem/i, /I will release/i]); },
        async shaman() {
            await ready(JUNGLE); await travel(AT.mouth, 'the caves'); await go({ x: 2790, z: 9335 }, 'the flames', 1);
            await sdk.sendInteractLoc(2790, 9333, FIRE, 2); await listen(() => false, [once(/who are you/i)]);   // Gujuo explains the bowl only after this question; the first options cover the rest
        },
        async flames() { await this.shaman(); await gujuo([/I need some pure water/i, /something about 'pure'/i, /what kind of a vessel|how do I bless/i].map(once).concat(/thanks/i)); },
        async bowl() {
            const bowls = [ITEM.bowl, ITEM.blessed, ITEM.water], any = () => bowls.some(held);
            if (!any()) {
                await home(); await q.pack(AT.seers, [[ITEM.hammer, 1]], [[KIT.gold, 10], ...bowls]);
                if (!any()) { await go(AT.anvil, 'the anvil', 1); await use(LOC.anvil, 'the anvil', () => held(ITEM.bowl), YES, KIT.gold); }
                await go(AT.seers, 'the bank', 3); await bot.openBank(); await bot.depositItem(slot(bowls.find(held)!)!, 1); await bot.closeBank();   // so that the next pack finds it
            }
            await ready([...JUNGLE, ...CAVE, [ITEM.law, 4], [ITEM.soul, 1], [ITEM.mind, 1], [ITEM.earth, 1]], [...GEMS.map(([id]) => id), [ITEM.prayer, 3]], 28);
            if (!held(ITEM.blessed) && !held(ITEM.water)) { await go(AT.pool, 'the sacred pool', 2); await gujuo([/like (you )?to bless my gold bowl/i], () => held(ITEM.blessed)); }
            await fill();
        },
        async demon() {
            await ready([...JUNGLE, ...CAVE], [ITEM.book, [ITEM.law, 3], ITEM.soul, ITEM.mind, ITEM.earth, ...GEMS.map(([id]) => id), [ITEM.prayer, 5]], 28);
            await bindingBook();
            if (!held(ITEM.water)) await fill();
            await travel(AT.shaman, 'Ungadulu', 2);
            const won = () => heard(/I shall return for you when/i);
            for (let i = 0; i < 4 && !npc(NPC.demon); i++) { const u = npc(NPC.ungadulu); if (u) await sdk.sendUseItemOnNpc(slot(ITEM.book)!.slot, u.index); await listen(() => !!npc(NPC.demon)); }
            await battle(NPC.demon, 'Nezikchened', won); await sdk.waitForTicks(12);
        },
        async seeds() {
            await ready([...JUNGLE], [...CAVE.map(([id]) => id)]);
            if (!held(ITEM.seeds)) await seedsAgain();
            if (!held(ITEM.water)) await fill();
            await mix(ITEM.seeds, ITEM.water, ITEM.sprouts);
        },
        async dry() { await ready([...JUNGLE, [ITEM.blessed, 1]]); await fill(() => false); },
        async ask() { await ready(JUNGLE); await gujuo([/pool has dried up/i, /where is the source/i, /if I went, could you help me/i].map(once).concat(/thanks/i)); },
        async heart() {
            if (!below(here())) {
                await ready([...JUNGLE, ...CAVE, [KIT.orb, 1], [KIT.cosmic, 3], [ITEM.runewater, 30]], [ITEM.rope, ITEM.vial, ITEM.mixture, KIT.ardrigal, KIT.snakeweed, [ITEM.prayer, 5]], 28);
                if (!held(ITEM.potion) && !held(ITEM.mixture) && held(KIT.ardrigal)) await mix(KIT.ardrigal, ITEM.vial, ITEM.mixture);   // refused before Gujuo explains it
                if (!held(ITEM.potion) && held(ITEM.mixture)) await mix(KIT.snakeweed, ITEM.mixture, ITEM.potion);
                await travel(AT.top, 'the Viyeldi caves', 2);
            }
            const whole = () => held(ITEM.heart) || held(ITEM.glowing);
            for (const [id, who, piece, at] of [[NPC.tojalon, 'San Tojalon', ITEM.chunk, p(2393, 4713)], [NPC.senay, 'Irvig Senay', ITEM.hunk, p(2404, 4712)], [NPC.devere, 'Ranalph Devere', ITEM.lump, p(2417, 4700)]] as const) {
                if (whole()) break;
                if (held(piece)) continue;
                await travel(at, who, 3); await battle(id, who, () => held(piece) || heard(/fought the good fight/i)); await h.chat();
            }
            if (!whole()) {
                await travel(AT.furnace, 'the furnace', 2);
                for (const piece of [ITEM.chunk, ITEM.hunk, ITEM.lump]) if (held(piece)) await use(LOC.furnace, 'the furnace', () => !held(piece), [], piece);
                await listen(whole);
                if (!whole()) await use(LOC.furnace, 'the furnace', whole, [], undefined, 2);
            }
            if (!held(ITEM.glowing)) { await travel(AT.eye, "the dragon's eye", 2); await use(LOC.eye, "the dragon's eye", () => held(ITEM.glowing), [], ITEM.heart); }
            await travel(AT.recess, 'the recess', 2); await use(LOC.recess, 'the recess', () => !held(ITEM.glowing), [], ITEM.glowing);
        },
        async spirit() {
            if (!below(here())) await ready([...JUNGLE, ...CAVE, [KIT.orb, 1], [KIT.cosmic, 3], [ITEM.runewater, 30]], [[ITEM.prayer, 5]], 28);
            const rock = async (ok: () => boolean) => {
                for (let i = 0; i < 6 && !ok(); i++) {
                    await travel(AT.boulder, 'the boulder', 2);
                    const b = npc(NPC.zekin) ?? npc(NPC.boulder); if (b) await sdk.sendInteractNpc(b.index, 1);
                    await listen(ok, [/er\.* me/i, /I need it for my quest/i, /what can I do about that/i, /do what I must/i, /^ok, I'll do it/i]);
                }
                if (!ok()) throw new Error(`the spirit won't have it: ${q.last()}`);
            };
            if (!held(ITEM.dagger) && !held(ITEM.dagged)) await rock(() => held(ITEM.dagger) || !!npc(NPC.demon));
            for (let i = 0; i < 8 && held(ITEM.dagger); i++) {   // he talks and then falls apart, so the dagger has to be quick
                await travel(AT.hat, "Viyeldi's hat", 1);
                await sdk.sendPickup(2379, 4712, ITEM.hat); await sdk.waitForCondition(() => !!npc(NPC.viyeldi), 6_000).catch(() => {});
                for (let j = 0, v; j < 8 && held(ITEM.dagger) && (v = npc(NPC.viyeldi)); j++) {   // refused while he is still rising
                    if (sdk.getState()!.dialog.isOpen) await sdk.sendCloseModal();
                    const r = await sdk.sendUseItemOnNpc(slot(ITEM.dagger)!.slot, v.index); await sdk.waitForTicks(2);
                    if (j === 0 || j === 7) console.log(`stab: ${r.message} | ${q.last()}`);
                }
                if (held(ITEM.dagger)) await h.chat();
            }
            if (held(ITEM.dagger)) throw new Error(`Viyeldi won't be stabbed: ${q.last()}`);
            await rock(() => !!npc(NPC.demon));
            await battle(NPC.demon, 'Nezikchened', () => heard(/ready myself for our next encounter/i)); await sdk.waitForTicks(10);
        },
        async water() {
            if (!below(here())) await ready([...JUNGLE, ...CAVE, [ITEM.blessed, 1], [KIT.orb, 1], [KIT.cosmic, 3], [ITEM.runewater, 30]], [[ITEM.prayer, 5]], 28);
            await travel(AT.boulder, 'the boulder', 0);
            for (let i = 0; i < 6 && !held(ITEM.water); i++) {
                const b = npc(NPC.boulder); if (b) await sdk.sendInteractNpc(b.index, 1);
                await sdk.waitForTicks(5);
                await use(LOC.spring, 'the spring', () => held(ITEM.water), [], ITEM.blessed).catch(e => { if (i === 5) throw e; });
            }
        },
        async plant() {
            await ready([...JUNGLE]);
            for (let i = 0; i < 8 && !held(ITEM.totem); i++) {
                if (!held(ITEM.water)) await fill();
                if (!held(ITEM.sprouts)) { if (!held(ITEM.seeds)) await seedsAgain(); await mix(ITEM.seeds, ITEM.water, ITEM.sprouts); await fill(); }
                await leave(); await go(AT.soil, 'the fertile soil', 1);
                const tree = async (id: number, ms = 15_000) => { for (const end = Date.now() + ms; Date.now() < end; await sdk.waitForTicks(1)) if ((await sdk.scanNearbyLocs(5)).some(l => l.id === id)) return true; return false; };
                const on = async (item: number, id: number) => { await sdk.sendUseItemOnLoc(slot(item)!.slot, 2778, 2916, id); };
                await on(ITEM.sprouts, LOC.soil);
                if (!await tree(LOC.sapling)) { console.log(`the seed failed: ${q.last()}`); await h.chat(); await sdk.waitForTicks(5); continue; }
                const grow = async (item: number, id: number, next: number) => {   // refused while the tree is still changing
                    for (let j = 0; j < 12; j++) { if (await tree(next, 500)) return true; if (held(item)) await on(item, id); await sdk.waitForTicks(2); }
                    console.log(`the tree stopped at ${id}: ${q.last()}`); return false;
                };
                if (!await grow(ITEM.water, LOC.sapling, LOC.adult) || !await grow(ITEM.axe, LOC.adult, LOC.felled) || !await grow(ITEM.axe, LOC.felled, LOC.trimmed) || !await grow(ITEM.axe, LOC.trimmed, LOC.pole)) continue;
                for (let j = 0; j < 8 && !held(ITEM.totem); j++) { await sdk.sendInteractLoc(2778, 2916, LOC.pole, 1); await sdk.waitForTicks(3); }
            }
            if (!held(ITEM.totem)) throw new Error(`no totem pole: ${q.last()}`);
        },
        async pole() {
            await ready([...JUNGLE, [ITEM.totem, 1]], [[ITEM.prayer, 5]], 18); await leave();
            const replace = async () => { await go(AT.evil, 'the evil totem pole', 1); await sdk.sendUseItemOnLoc(slot(ITEM.totem)!.slot, 2793, 2908, LOC.evil); await listen(() => !held(ITEM.totem) || [NPC.demon, NPC.tojalon, NPC.senay, NPC.devere].some(id => !!npc(id))); };
            await replace();
            if (held(ITEM.totem)) {
                const won = () => heard(/revenge myself upon you/i);
                await battle([NPC.tojalon, NPC.senay, NPC.devere, NPC.demon], 'Nezikchened and his dead heroes', won); await sdk.waitForTicks(8); await replace();
            }
            await gujuo([/thanks/i], () => held(ITEM.gilded));
        },
        async gift() { await ready(JUNGLE); await gujuo([/lost the tribal gift/i, /thanks/i], () => held(ITEM.gilded)); },
        async 'hand in'() {
            if (!held(ITEM.gilded) || !held(ITEM.mapDone)) { await home(); await q.pack(AT.seers, [[ITEM.law, 1], [ITEM.air, 5], [ITEM.gilded, 1], [ITEM.mapDone, 1]]); }
            await home(); await go(AT.gate, "the Legends' Guild", 2); await go(AT.radimus, 'Radimus', 2); await talk(NPC.radimus, 'Radimus');
        },
        async train() {
            const inHall = () => Math.abs(me().worldX - 2728) < 14 && me().worldZ >= 3374 && me().worldZ < 3388;
            if (!inHall() && !q.near(AT.hall, 120)) await home();
            for (let i = 0; i < 6 && !inHall(); i++) { await go(AT.hall, 'the guild doors', 1); await sdk.sendInteractLoc(2729, 3373, LOC.guild, 1); await sdk.waitForCondition(() => me().worldZ >= 3373, 6_000).catch(() => {}); await sdk.waitForTicks(2); await sdk.sendWalk(2728, 3376); await sdk.waitForTicks(4); }
            for (let i = 0; i < 6; i++) { await talk(NPC.radimus, 'Radimus', [/^yes, I'll train/i, /attack/i]); if (heard(/quest complete/i)) break; }
        },
    });
}, { timeout: 5 * 60 * 60_000 });

if (import.meta.main) await main();
