import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Big Chompy Bird Hunting, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/chompy.ts
const JOURNAL = 673, SHARK = 385;
const ID = { feather: 314, knife: 946, chisel: 1755, axe: 1359, coins: 995, bones: 2859, tips: 2861, logs: 2862, shaft: 2864, headless: 2865, arrow: 2866, bellows: 2871, toad: 2875, raw: 2876, cooked: 2882, bow: 2883, onion: 1957, potato: 1942, cabbage: 1965, tomato: 1982, doogle: 1573, equa: 2128 };
const FULL = [2874, 2873, 2872];   // bellows with one, two and three puffs of swamp gas
const NPC = { rantz: 1010, fycie: 1011, bugs: 1012, toad: 1013, bait: 1014, chompy: 1015, dead: 1016, wolf: 95 };
const LOC = { cave: 3379, caveOut: 3381, chest: 3377, chestOpen: 3378, spit: 3375, gas: 684, tree: 2023, onion: 3366, potato: 312, cabbage: 1161 };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    shantay: [0, 3222, 3218, 3304, 3122], rantz: [0, 2757, 3478, 2630, 2983], tree: [0, 2630, 2983, 2598, 2976], wolves: [0, 2630, 2983, 2605, 2962], toads: [0, 2630, 2983, 2596, 2968], bait: [0, 2630, 2983, 2636, 2966],
    onion: [0, 2630, 2983, 2583, 2966], tomato: [0, 2630, 2983, 2584, 2966], doogle: [0, 2630, 2983, 2561, 2972], cabbage: [0, 2630, 2983, 2573, 2966], potato: [0, 2630, 2983, 2587, 2982], equa: [0, 2630, 2983, 2639, 2953],
    spit: [0, 2630, 2983, 2630, 2989], cave: [0, 2630, 2983, 2630, 2997], fycie: [0, 2647, 9379, 2650, 9392], bugs: [0, 2647, 9379, 2640, 9392], chest: [0, 2647, 9379, 2637, 9397],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'arrows' | 'ask' | 'toad' | 'bait' | 'watch' | 'bow' | 'hunt' | 'show' | 'cook' | 'serve';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/I'd better take it to them/i, 'serve'], [/That cheeky ogre/i, 'cook'], [/I should take this raw chompy/i, 'show'], [/starve to death if I don't help/i, 'hunt'], [/has lent me an Ogre bow/i, 'hunt'], [/should try to shoot a chompy/i, 'bow'],
        [/should see how Rantz/i, 'watch'], [/should drop a toad/i, 'bait'], [/need to bring Rantz a/i, 'toad'], [/need to get some 'fatsy/i, 'ask'], [/agreed to get Rant/i, 'arrows'], [/I can start this quest/i, 'start']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot } = q, SEERS = { x: 2726, z: 3491 };
    const spot = (p: Place) => ({ x: WALKS[p][3], z: WALKS[p][4] }), go = (p: Place, d = 1) => q.go(spot(p), p, d);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0), inCave = () => me().worldZ > 9000;
    const npc = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
    const rantz = async (answers: RegExp[]) => { await cave(false); await go('rantz', 6); await q.talk(NPC.rantz, 'Rantz', answers); };
    async function cave(into: boolean) {
        if (inCave() === into) return;
        if (into) { await go('cave'); await q.use(LOC.cave, 'the cave', inCave); return; }
        await q.go({ x: 2647, z: 9379 }, 'the way out', 1); await q.use(LOC.caveOut, 'the way out', () => !inCave());
    }
    async function kit() {
        if (me().worldZ < 3010 || inCave()) return;
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(SEERS, [[563, 4], [556, 30], [557, 2], [554, 2], [ID.chisel, 1], [ID.axe, 1], [ID.coins, 2000], [SHARK, 5]], [ID.feather, ID.knife, ID.bones, ID.tips, ID.logs, ID.shaft, ID.headless, ID.arrow, ID.bellows, ...FULL, ID.toad, ID.raw, ID.cooked, ID.bow]);
        if (count(ID.feather) < 80 || !held(ID.knife)) { await q.tele('lumbridge'); await q.buy(ID.feather, 80, spot('shantay'), /^shantay$/i, /^feather$/i); await q.buy(ID.knife, 1, spot('shantay'), /^shantay$/i, /^knife$/i); await bot.closeShop(); await q.tele('camelot'); }
        await go('rantz', 3);
    }
    /** Wolf bones, wood from the bent little trees and four feathers for each arrow. */
    async function arrows(n: number) {
        await cave(false);
        for (let i = 0; i < 12 && count(ID.arrow) + Math.max(count(ID.headless), count(ID.shaft)) < n; i++) {
            if (!held(ID.logs)) { await go('tree', 3); await q.use(LOC.tree, 'an achey tree', () => held(ID.logs)); }
            const had = count(ID.shaft); await sdk.sendUseItemOnItem(slot(ID.knife)!.slot, slot(ID.logs)!.slot); await sdk.waitForCondition(() => count(ID.shaft) > had, 6_000).catch(() => {});
        }
        for (let i = 0; i < 12 && count(ID.arrow) + count(ID.tips) < n; i++) {
            if (!held(ID.bones)) { const down = () => sdk.getGroundItems().find(g => g.id === ID.bones); await go('wolves', 8); if (!down()) await q.fight(NPC.wolf, 'a wolf', () => !!down()); await bot.pickupItem(down()!); }
            if (!held(ID.bones)) continue;
            const had = count(ID.tips); await sdk.sendUseItemOnItem(slot(ID.chisel)!.slot, slot(ID.bones)!.slot); await sdk.waitForCondition(() => count(ID.tips) > had, 6_000).catch(() => {});
        }
        for (let i = 0; i < 12 && count(ID.arrow) < n; i++) {
            const had = count(ID.arrow), h = count(ID.headless);
            if (h < 1 || held(ID.shaft)) { if (!held(ID.shaft)) break; await sdk.sendUseItemOnItem(slot(ID.feather)!.slot, slot(ID.shaft)!.slot); await sdk.waitForCondition(() => count(ID.headless) > h, 6_000).catch(() => {}); }
            else { await sdk.sendUseItemOnItem(slot(ID.tips)!.slot, slot(ID.headless)!.slot); await sdk.waitForCondition(() => count(ID.arrow) > had, 6_000).catch(() => {}); }
        }
        console.log(`${count(ID.arrow)} ogre arrows`);
    }
    async function toads(n: number) {
        if (held(ID.toad)) return;
        const puff = () => FULL.find(held);
        if (puff() === undefined && !held(ID.bellows)) {
            await cave(true); await go('chest', 1);
            await q.use(LOC.chest, 'the ogre chest', () => sdk.getNearbyLocs().some(l => l.id === LOC.chestOpen)); await q.use(LOC.chestOpen, 'the open chest', () => held(ID.bellows));
        }
        await cave(false); await go('toads', 3);
        for (let i = 0; i < 25 && count(ID.toad) < n; i++) {
            if (puff() === undefined) { await go('toads', 3); await q.use(LOC.gas, 'swamp gas', () => puff() !== undefined, [], ID.bellows); }
            const t = npc(NPC.toad), had = count(ID.toad);
            if (t) await sdk.sendUseItemOnNpc(slot(puff()!)!.slot, t.index);
            await sdk.waitForCondition(() => count(ID.toad) > had, 9_000).catch(() => {});
        }
        if (!held(ID.toad)) throw new Error(`no toads: ${q.last()}`);
        console.log(`${count(ID.toad)} bloated toads`);
    }
    async function bait() { await go('bait', 1); await lay(); }
    async function lay() { await sdk.sendUseItem(slot(ID.toad)!.slot, 1); await sdk.waitForTicks(3); console.log(`bait: ${q.last()}`); }
    async function hunt() {
        await arrows(12);
        for (let i = 0; i < 12 && !held(ID.raw); i++) {
            await toads(3); await go('bait', 6);
            for (const id of [ID.bow, ID.arrow]) if (held(id)) await bot.equipItem(slot(id)!);
            // one toad draws no bird four times in ten, so all of them go out at once, a step apart
            if (!npc(NPC.chompy)) { for (let z = 2966; held(ID.toad) && !npc(NPC.chompy) && z > 2963; z--) { await q.go({ x: 2636, z }, 'bait', 0); await lay(); } await q.go({ x: 2636, z: 2973 }, 'a hiding place', 1); await sdk.waitForCondition(() => !!npc(NPC.chompy), 75_000).catch(() => {}); }
            for (let shots = 0, b; shots < 25 && (b = npc(NPC.chompy)); shots++) { const r = await bot.attack(b); if (shots % 5 === 0) console.log(`shot ${shots} at the chompy ${b.distance} tiles off: ${r.message}`); await sdk.waitForTicks(4); }
            await sdk.waitForTicks(3);
            const dead = npc(NPC.dead) ?? sdk.getNearbyNpcs().find(n => n.id === NPC.dead);
            if (dead) { await sdk.sendInteractNpc(dead.index, 4); await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === ID.raw), 8_000).catch(() => {}); }
            const meat = sdk.getGroundItems().find(g => g.id === ID.raw); if (meat) await bot.pickupItem(meat);
            console.log(`chompy: ${held(ID.raw) ? 'got it' : q.last()}`);
        }
        if (!held(ID.raw)) throw new Error('no chompy bird');
    }
    /** They each want one of two seasonings: everything grows nearby, so he brings all six. */
    async function seasonings() {
        await cave(false);
        for (const p of ['onion', 'cabbage', 'potato'] as const) if (!held(ID[p])) { await go(p, 2); await q.use(LOC[p], p, () => held(ID[p]), [], undefined, 2); }
        for (const p of ['tomato', 'doogle', 'equa'] as const) if (!held(ID[p])) await q.pickUp(ID[p], spot(p), p, 3);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await kit(); await rantz([/I'll make you some/i]); },
        arrows: async () => { await kit(); await arrows(18); await rantz([/^ok, thanks/i]); },
        // his list of questions never ends by itself, so the first one is asked once and then he says thanks
        ask: async () => { let asked = false; const come = /how do we make/i; await rantz([{ test: (s: string) => (!asked && come.test(s) ? asked = true : asked && /^ok, thanks/i.test(s)) } as RegExp]); },
        toad: async () => { await kit(); await toads(3); await rantz([]); },
        bait: async () => { await toads(3); await bait(); },
        watch: async () => { for (let i = 0; i < 6 && !/rubbish/i.test(q.h.messages().slice(-6).join(' ')); i++) { if (!npc(NPC.bait) && !npc(NPC.chompy)) { await toads(3); await bait(); } await go('rantz', 8); await sdk.waitForCondition(() => /rubbish/i.test(q.h.messages().slice(-6).join(' ')), 60_000).catch(() => {}); } },
        bow: () => rantz([/let me have a go/i, /quite strong/i]),
        hunt,
        show: () => rantz([]),
        cook: async () => {
            await cave(true); await go('fycie', 3); await q.talk(NPC.fycie, 'Fycie'); await go('bugs', 3); await q.talk(NPC.bugs, 'Bugs');
            for (let i = 0; i < 4 && !held(ID.cooked); i++) {
                await seasonings(); if (!held(ID.raw)) await hunt();
                await go('spit', 1); await q.use(LOC.spit, 'the spit', () => held(ID.cooked) || !held(ID.raw), [], ID.raw); await sdk.waitForCondition(() => held(ID.cooked), 15_000).catch(() => {});
                if (sdk.getState()!.dialog.isOpen) await q.h.chat(); console.log(`spit: ${q.last()}`);
            }
        },
        serve: () => rantz([]),
    });
    while (held(ID.toad)) { await sdk.sendDropItem(slot(ID.toad)!.slot); await sdk.waitForTicks(2); }   // no bank takes them, and the next quest banks everything
}, { timeout: 120 * 60_000 });
