import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';
import { AT as CITY, ogreCity } from './watchtower';

// The Watchtower from where watchtower.ts ends (relic and cake handed over): the riddle, the skavid caves, the shamans, the lever.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/watchtower_end.ts
const JOURNAL = 7349;
const ITEM = {
    law: 563, air: 556, coins: 995, gold: 2357, death: 560, rope: 954, shark: 385, weed: 199, guam: 249, water: 227, pestle: 233, batBones: 530, groundBones: 2391, pick: 1275, shield: 1540,
    map: 2376, candle: 33, shade: 2398, berries: 247, guamVial: 91, mixed: 2390, potion: 2394, magicPotion: 2395, crystals: [2380, 2381, 2382, 2383], scroll: 2396,
};
const NPC = { cityGuard: 862, scared: 863, mad: 864, enclaveGuard: 870, shaman: 871, wizard: 872 };
const LOC = { towerLadder: 2833, ladderUp: 2796, hillGate: 2787, lever: 2794, tree: 2326, swing: 2324, enclaveExit: 2813, rock: 2816 };
/** Cave n: its mouth's loc is 2804 + n, the way out 2816 + n. `lands` is where the mouth drops him, `mouth` where the way out does. */
export const CAVES: Record<1 | 2 | 3 | 4 | 5 | 6, { mouth: Pt; lands: Pt; npc: number; at: Pt }> = {
    1: { mouth: { x: 2562, z: 3024 }, lands: { x: 2498, z: 9418 }, npc: 868, at: { x: 2503, z: 9414 } },
    2: { mouth: { x: 2524, z: 3070 }, lands: { x: 2532, z: 9469 }, npc: 865, at: { x: 2530, z: 9464 } },
    3: { mouth: { x: 2540, z: 3054 }, lands: { x: 2518, z: 9455 }, npc: 866, at: { x: 2515, z: 9451 } },
    4: { mouth: { x: 2553, z: 3054 }, lands: { x: 2498, z: 9451 }, npc: 867, at: { x: 2500, z: 9450 } },
    5: { mouth: { x: 2552, z: 3034 }, lands: { x: 2504, z: 9441 }, npc: NPC.scared, at: { x: 2499, z: 9432 } },
    6: { mouth: { x: 2529, z: 3013 }, lands: { x: 2522, z: 9411 }, npc: NPC.mad, at: { x: 2523, z: 9412 } },
};
export const AT = {
    candle: { x: 2547, z: 3113 }, shade2: { x: 2530, z: 9462 }, shade6: { x: 2528, z: 9415 }, berries: { x: 2512, z: 3084 }, enclaveGuard: { x: 2506, z: 3038 }, hillGate: { x: 2549, z: 3030 }, enclave: { x: 2588, z: 9410 },
    shamans: [{ x: 2582, z: 9436 }, { x: 2592, z: 9435 }, { x: 2606, z: 9437 }], rock: { x: 2590, z: 9448 }, enclaveExit: { x: 2598, z: 9467 }, cityGuard: { x: 2541, z: 3031 },
};

/** Which cave a spot underground belongs to: the one with the nearest way in. */
export function caveAt(t: Pt) {
    const far = (n: number) => { const c = CAVES[n as 1].lands; return Math.max(Math.abs(c.x - t.x), Math.abs(c.z - t.z)); };
    return ([1, 2, 3, 4, 5, 6] as const).toSorted((a, b) => far(a) - far(b))[0]!;
}
export type Step = 'riddle' | 'scared' | 'ig' | 'ar' | 'cur' | 'nod' | 'mad' | 'nightshade' | 'advice' | 'potion' | 'enchant' | 'shamans' | 'rock' | 'crystals' | 'lever';
/** Lines of finished stages stay in the journal, so the furthest one decides. */
export function readJournal(t: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(t)) return 'done';
    if (/need to throw the lever/i.test(t)) return 'lever';
    if (/able to mine the Rock/i.test(t)) return 'rock';
    if (/I need to (return all|recover some of) the crystals/i.test(t)) return 'crystals';
    if (/I need to kill \d ogre shaman/i.test(t)) return 'shamans';
    if (/get it enchanted/i.test(t)) return 'enchant';
    if (/I need to make the potion/i.test(t)) return 'potion';
    if (/I need to defeat the ogre shamans/i.test(t)) return 'advice';
    if (/find out how to get in/i.test(t)) return 'nightshade';
    if (/I need to search the skavid caves/i.test(t)) {
        if (!/taught a few words/i.test(t)) return 'scared';
        const lesson = (['ig', 'ar', 'cur', 'nod'] as const).find(w => !new RegExp(`- '${w}'`, 'i').test(t));
        return lesson ?? 'mad';
    }
    if (/gave the ogre relic/i.test(t) && /gave the north-east guard a rock cake/i.test(t)) return 'riddle';
    throw new Error(`watchtower.ts comes first, or the journal says something new: ${t.slice(0, 500)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot, go, use, talk, listen, near } = q;
    const city = ogreCity(bot, sdk, q.go);
    const below = () => me().worldZ > 9400 && me().worldZ < 9800, inEnclave = () => below() && me().worldX > 2560;
    const here = () => ({ x: me().worldX, z: me().worldZ });
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);

    async function leaveCave() {
        if (!below() || inEnclave()) return;
        const n = caveAt(here());
        await go(CAVES[n].lands, 'the way out', 2);
        await use(2816 + n, 'the way out', () => !below());
        if (n === 6) await go(CAVES[5].mouth, 'round the hill', 2);   // that mouth's ledge would pass for the city's
    }
    /** Out to where the whole map can be walked again. */
    async function out() {
        await leaveCave();
        if (inEnclave()) { await go(AT.enclaveExit, 'the way out', 1); await use(LOC.enclaveExit, 'the way out', () => !below()); }
        for (let i = 0; i < 4 && me().level > 0; i++) await q.h.climb('down', /ladder/i);
        if (me().worldZ > 9400 || me().level > 0 || city.at() === 'island' || city.at() === 'ledge') await q.tele('camelot');
        else if (city.at() === 'grew') { await go(CITY.swing, 'the swing back', 0); await use(LOC.swing, 'the swing back', () => city.at() === 'out'); }
    }
    /** Food, gear and everything the quest uses. What a step has made or found comes back out of the bank. */
    async function kit(must = ITEM.law) {
        if (held(must) && count(ITEM.shark) >= 5 && held(ITEM.crystals[0]!)) return;
        await out(); await go(CITY.bank, 'the bank', 3); await q.dress(); await q.dress([ITEM.shield]);
        await q.pack(CITY.bank, [[ITEM.law, 4], [ITEM.air, 20], [ITEM.coins, 100], [ITEM.shark, 9], [ITEM.pick, 1]],
            [ITEM.gold, ITEM.death, ITEM.rope, ITEM.weed, ITEM.water, ITEM.pestle, ITEM.batBones, ...ITEM.crystals, ITEM.map, ITEM.candle, ITEM.shade, ITEM.shade, ITEM.berries, ITEM.potion, ITEM.magicPotion]);
    }
    async function cave(n: keyof typeof CAVES) {
        if (below() && !inEnclave() && caveAt(here()) === n) return;
        await kit(n === 6 ? ITEM.gold : undefined); await out();
        if (!held(ITEM.candle)) await q.pickUp(ITEM.candle, AT.candle, 'the lit candle', 1);
        for (let i = 0; i < 4 && n === 6 && me().worldZ >= 3028; i++) {   // these guards want a gold bar, and first throw him down the hill to fetch it
            await go(AT.hillGate, 'the hill gate', 2);
            const gate = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.hillGate);
            if (gate) await sdk.sendInteractLoc(gate.x, gate.z, gate.id, 1);
            await listen(() => me().worldZ < 3028);
        }
        await go(CAVES[n].mouth, `cave ${n}`, 2);
        await use(2804 + n, `cave ${n}`, () => near(CAVES[n].lands, 4));
    }
    async function lesson(n: 1 | 2 | 3 | 4, word: RegExp) {
        await cave(n); await go(CAVES[n].at, 'the skavid', 2);
        await talk(CAVES[n].npc, 'the skavid', [word]);
        if (n === 2 && !held(ITEM.shade)) await q.pickUp(ITEM.shade, AT.shade2, 'the nightshade');
    }
    async function wizard() {
        await kit();
        if (me().level !== 2) {
            await out(); await go(CITY.tower, 'the Watchtower', 1);
            await use(LOC.towerLadder, 'the ladder', () => me().level === 1); await use(LOC.ladderUp, 'the second ladder', () => me().level === 2);
        }
        await talk(NPC.wizard, 'the wizard'); await listen(() => false);
    }
    async function enclave() {   // the guard can't stand nightshade
        if (inEnclave()) return;
        await kit();
        if (!held(ITEM.shade)) { await cave(2); await q.pickUp(ITEM.shade, AT.shade2, 'the nightshade'); }
        if (city.at() !== 'city') { await out(); await city.enter(); }
        for (let i = 0; i < 5 && !inEnclave(); i++) {
            await q.eat(); await go(AT.enclaveGuard, 'the enclave guard', 3);
            const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.enclaveGuard).sort((a, b) => a.distance - b.distance)[0];
            if (!n || !held(ITEM.shade)) throw new Error(n ? 'out of nightshade' : 'no guard at the enclave');
            await bot.useItemOnNpc(slot(ITEM.shade)!, n); await listen(inEnclave);
        }
        if (!inEnclave()) throw new Error(`the guard did not budge: ${q.last()}`);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        riddle: async () => {   // the answer is a death rune
            await kit(); await city.toIsland(); await go(AT.cityGuard, 'the city guard', 3);
            const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.cityGuard).sort((a, b) => a.distance - b.distance)[0];
            if (!n || !held(ITEM.death)) throw new Error(n ? 'no death rune' : 'no guard on the island');
            await bot.useItemOnNpc(slot(ITEM.death)!, n); await listen(() => false);
            if (!held(ITEM.map)) throw new Error(`no map: ${q.last()}`);
            await out();
        },
        scared: async () => { await cave(5); await go(CAVES[5].at, 'the scared skavid', 2); await talk(NPC.scared, 'the scared skavid', [/not going to hurt you/i]); },
        cur: () => lesson(4, /^Cur\.$/), ar: () => lesson(3, /^Ar\.$/), ig: () => lesson(2, /^Ig\.$/), nod: () => lesson(1, /^Nod\.$/),
        mad: async () => {   // one of three questions at random, and a wrong answer costs nothing: the same word until it fits
            await cave(6); await go(CAVES[6].at, 'the mad skavid', 2);
            for (let i = 0; i < 25 && !held(ITEM.crystals[1]!); i++) { await talk(NPC.mad, 'the mad skavid', [/^Cur\.$/]); await sdk.waitForTicks(1); }
            const g = sdk.getGroundItems().find(g => g.id === ITEM.shade);
            if (g) await bot.pickupItem(g);   // one for each time past the guard
        },
        nightshade: enclave,
        advice: wizard,
        potion: async () => {
            await kit();
            if (!held(ITEM.berries)) {   // on Grew's island, a rope's swing away
                await out(); await go(CITY.rope, "the tree by Grew's island", 0);
                await use(LOC.tree, 'the rope swing', () => city.at() === 'grew', [], ITEM.rope);
                await q.pickUp(ITEM.berries, AT.berries, 'the jangerberries', 4);
                await out();
            }
            if (!held(ITEM.guam)) { await sdk.sendUseItem(slot(ITEM.weed)!.slot, 1); await sdk.waitForCondition(() => held(ITEM.guam), 4_000).catch(() => {}); }
            if (!held(ITEM.groundBones)) await q.mix(ITEM.pestle, ITEM.batBones, ITEM.groundBones);
            await q.mix(ITEM.guam, ITEM.water, ITEM.guamVial);   // any other order blows up
            await q.mix(ITEM.berries, ITEM.guamVial, ITEM.mixed);
            await q.mix(ITEM.groundBones, ITEM.mixed, ITEM.potion);
        },
        enchant: wizard,
        shamans: async () => {
            await enclave();
            for (let i = 0; i < 60 && !held(ITEM.crystals[2]!); i++) {
                await q.eat(70);
                const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.shaman).sort((a, b) => a.distance - b.distance)[0];
                if (!n) { await go(AT.shamans[i % 3]!, 'a shaman', 3); await sdk.waitForTicks(3); continue; }
                await bot.useItemOnNpc(slot(ITEM.magicPotion)!, n); await listen(() => held(ITEM.crystals[2]!));
            }
        },
        rock: async () => {
            await enclave(); await q.eat(70); await go(AT.rock, 'the Rock of Dalgroth', 2);
            await use(LOC.rock, 'the Rock of Dalgroth', () => held(ITEM.crystals[3]!), [], undefined, 2);
        },
        crystals: wizard,
        lever: async () => {
            if (me().level !== 2) await wizard();
            await use(LOC.lever, 'the lever', () => held(ITEM.scroll)); await listen(() => false);
            await sdk.sendUseItem(slot(ITEM.scroll)!.slot, 1); await listen(() => false);   // the Watchtower teleport
        },
    });
    await out();
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
