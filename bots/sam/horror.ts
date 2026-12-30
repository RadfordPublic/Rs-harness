import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { questing } from '../shared/quest';

// Horror from the Deep, start to finish (after the bar crawl, for the key at the Barbarian Outpost). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/horror.ts
const JOURNAL = 10135, SHARK = 385;
const ID = { law: 563, air: 556, water: 555, earth: 557, fire: 554, death: 560, coins: 995, iron: 440, coal: 453, steel: 2353, nails: 1539, hammer: 2347, tinder: 590, tar: 1939, bucket: 1925, seaweed: 401, ash: 1781, sand: 1783, glass: 1775, plank: 960, logs: 1511, key: 3848, dagger: 1205, arrow: 882 };
const NPC = { gunnjorn: 607, larrissa: 1336, jossik: 1335, young: 1347 };
const LOC = { pipe: 2287, bridgeWest: 4615, bridgeEast: 4616, door: 4577, stairs: 4568, stairsMid: 4569, lamp: 4588, ladder: [4383, 4380], wall: 4543, wayIn: 4545, hatch: 4485, furnace: 2781, sandpit: 2645, fire: 2732 };
/** The mother changes colour every 18 seconds, and each colour is only hurt by one thing. Green takes arrows: he waits that one out. */
export const WEAKNESS: Record<number, number | 'melee' | 'wait'> = { 1351: Spells.WIND_BLAST, 1352: Spells.WATER_BLAST, 1353: Spells.FIRE_BLAST, 1354: Spells.EARTH_BLAST, 1355: 'wait', 1356: 'melee' };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    seaweed: [0, 2757, 3478, 2699, 3729], sand: [0, 2757, 3478, 2543, 3105], furnace: [0, 2965, 3380, 2973, 3370], anvil: [0, 2973, 3370, 2951, 3450], tar: [0, 3222, 3218, 3173, 3179], planks: [0, 2757, 3478, 2553, 3575],
    outpost: [0, 2757, 3478, 2544, 3570], pipe: [0, 2546, 3570, 2552, 3561], gunnjorn: [0, 2552, 3558, 2541, 3549], bridgeEast: [0, 2757, 3478, 2599, 3608], lighthouse: [0, 2595, 3608, 2509, 3634],
    lamp: [2, 2442, 4603, 2442, 4600], wall: [1, 2518, 4618, 2515, 4626], hatch: [1, 2516, 4627, 2515, 4629], jossik: [0, 2515, 4632, 2517, 4633],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'key' | 'enter' | 'lamp' | 'jossik';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/must search this place|must defeat these sea monsters/i, 'jossik'], [/some way of fixing/i, 'lamp'], [/also need to use the key/i, 'enter'], [/also need to get the lighthouse key/i, 'key'], [/I can start this quest/i, 'start']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot } = q, SEERS = { x: 2726, z: 3491 };
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const inside = () => me().worldZ > 4500 && me().worldZ < 4700, cave = () => inside() && me().worldX > 2496, west = () => me().worldX < 2597 && me().worldZ > 3590 && me().worldZ < 3700;
    const prayMissiles = async (on: boolean) => { if (sdk.isPrayerActive('protect_from_missiles') !== on) { await sdk.sendTogglePrayer('protect_from_missiles'); await sdk.waitForTicks(1); } };
    const KEEP = [ID.glass, ID.sand, ID.ash, ID.seaweed, ID.tar, ID.plank, ID.plank, ID.key];

    async function bank(items: [number, number][], maybe: (number | [number, number])[] = []) {
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.pray(); await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(SEERS, [[ID.law, 8], [ID.air, 200], [ID.fire, 200], [ID.water, 130], [ID.earth, 37], [ID.hammer, 1], [ID.tinder, 1], ...items], [...KEEP, ...maybe]);
        if (count(ID.nails) < 8) { if (!(await bot.openBank()).success) throw new Error("the bank won't open"); await q.take(ID.nails, 8, false); await bot.closeBank(); }
    }
    /** Two planks, eight nails, swamp tar and molten glass, all made or found. */
    async function supplies() {
        const got = () => count(ID.plank) >= 2 && count(ID.nails) >= 8 && held(ID.tar) && held(ID.glass);
        if (got()) return;
        await bank([], [ID.bucket, ID.logs, [ID.iron, 4], [ID.coal, 8]]);   // on a second go the glass and nails may be made already
        if (got()) return;
        if (!held(ID.glass)) {
            if (!held(ID.sand)) {
                if (!held(ID.bucket)) await q.buy(ID.bucket, 1, { x: 2804, z: 3432 }, /^arhein$/i, /^bucket$/i);
                await go('sand', 2); await q.use(LOC.sandpit, 'sand', () => held(ID.sand), [], ID.bucket);
                await q.tele('camelot');
            }
            if (!held(ID.ash)) {
                if (!held(ID.seaweed)) { await go('seaweed', 3); await q.pickUp(ID.seaweed, { x: 2699, z: 3729 }, 'seaweed', 4); }
                await bot.burnLogs(/^logs$/i); await q.use(LOC.fire, 'soda ash', () => held(ID.ash), [/.*/], ID.seaweed);
            }
        }
        await q.tele('falador'); await go('furnace', 2);
        if (!held(ID.glass)) await q.use(LOC.furnace, 'molten glass', () => held(ID.glass), [], ID.ash);
        if (count(ID.nails) < 8) {
            for (let i = 0; i < 8 && count(ID.steel) < 4; i++) { const n = count(ID.steel); await q.use(LOC.furnace, 'steel', () => count(ID.steel) > n, [], ID.iron); }
            await go('anvil');
            for (let i = 0; i < 10 && count(ID.nails) < 8; i++) if (!(await bot.smithAtAnvil('steel nails', { timeout: 10_000 })).success) { await bot.closeInterface(); await sdk.waitForTicks(2); }
        }
        if (!held(ID.tar)) { await q.tele('lumbridge'); await q.pickUp(ID.tar, { x: WALKS.tar[3], z: WALKS.tar[4] }, 'swamp tar', 4); }
        await q.tele('camelot'); await go('planks');   // outside the outpost, along its north wall
        for (let i = 0; i < 30 && count(ID.plank) < 2; i++) { const g = sdk.getGroundItems().find(g => g.id === ID.plank); if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8); }
        if (!got()) throw new Error(`short: ${count(ID.plank)} planks, ${count(ID.nails)} nails, tar ${held(ID.tar)}, glass ${held(ID.glass)}`);
    }
    async function plank(id: number) {
        if (count(ID.plank) < 1) return;
        const n = count(ID.plank), l = (await sdk.scanNearbyLocs(8)).find(l => l.id === id);
        if (!l) throw new Error('no broken bridge here');
        await sdk.sendUseItemOnLoc(slot(ID.plank)!.slot, l.x, l.z, id); await sdk.waitForCondition(s => count(ID.plank) < n || s.dialog.isOpen, 10_000).catch(() => {});
        console.log(`bridge: ${(await q.h.chat()).slice(-120) || q.last()}`);
    }
    /** Over the broken bridge: a jump until both planks are on, a walk after that. */
    async function cross(toWest: boolean, mend: boolean) {
        if (west() === toWest) { if (mend) await plank(toWest ? LOC.bridgeWest : LOC.bridgeEast); return; }
        if (toWest) await go('bridgeEast'); else await q.go({ x: 2595, z: 3608 }, 'the bridge', 1);
        if (mend) await plank(toWest ? LOC.bridgeEast : LOC.bridgeWest);
        await q.eat(40); await q.use(toWest ? LOC.bridgeEast : LOC.bridgeWest, 'the broken bridge', () => west() === toWest);
        await sdk.waitForTicks(3); if (mend) await plank(toWest ? LOC.bridgeWest : LOC.bridgeEast);
    }
    async function enter() {
        if (inside()) return;
        await cross(true, true); await go('lighthouse', 2);
        await q.use(LOC.door, 'the lighthouse door', inside);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await supplies(); await cross(true, false); await go('lighthouse', 3); await q.talk(NPC.larrissa, 'Larrissa', [/with what/i, /how can I help/i, /okay, I'll help/i, /see what I can do/i]); },
        key: async () => {
            await supplies(); if (west()) await cross(false, true);
            await q.outpost(true);
            await go('pipe'); await q.use(LOC.pipe, 'the pipe', () => me().worldZ <= 3558);
            await go('gunnjorn', 3); await q.talk(NPC.gunnjorn, 'Gunnjorn');
            await q.go({ x: 2552, z: 3558 }, 'the pipe', 1); await q.use(LOC.pipe, 'the pipe', () => me().worldZ >= 3561);
            await q.outpost(false);
        },
        enter,
        lamp: async () => {
            await supplies(); await enter();
            if (me().level === 0) await q.use(LOC.stairs, 'the stairs', () => me().level === 1);
            if (me().level === 1) await q.use(LOC.stairsMid, 'the stairs', () => me().level === 2, [], undefined, 2);
            await go('lamp', 2);
            const l = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.lamp);
            if (!l) throw new Error('no lamp');
            for (const id of [ID.tar, ID.tinder, ID.glass]) if (held(id) && inside()) { await sdk.sendUseItemOnLoc(slot(id)!.slot, l.x, l.z, l.id); await sdk.waitForTicks(6); await q.h.chat(); console.log(`lamp: ${q.last()}`); }
        },
        jossik: async () => {
            if (!inside() && (me().level === 0 || count(SHARK) < 6 || count(ID.death) < 30)) {
                // Six things go in the strange wall: one rune of each element, a blade and an arrow.
                await bank([[ID.death, 90], [SHARK, 13]], [ID.dagger, ID.arrow]); await enter();
            }
            if (!inside() && me().level === 2) await q.use(4570, 'the stairs', () => me().level === 1);
            if (!cave() && me().level === 1) await q.use(LOC.stairsMid, 'the stairs', () => me().level === 0, [], undefined, 3);
            if (!cave()) await q.use(LOC.ladder[0], 'the ladder down', cave);
            if (count(SHARK) < 6 || count(ID.death) < 30) { await q.tele('camelot'); return; }   // straight from the lamp: come back equipped
            if (me().level === 1 && me().worldZ < 4627) {
                await go('wall');
                const w = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.wall)!;
                for (const id of [ID.fire, ID.water, ID.earth, ID.air, ID.dagger, ID.arrow]) if (held(id)) {
                    await sdk.sendUseItemOnLoc(slot(id)!.slot, w.x, w.z, w.id); await sdk.waitForCondition(s => s.dialog.isOpen, 4_000).catch(() => {}); await q.h.chat([/^yes$/i]); await sdk.waitForTicks(1);
                }
                console.log(`wall: ${q.last()}`);
                await q.use(LOC.wayIn, 'the strange wall', () => me().worldZ >= 4627);
            }
            await prayMissiles(true);
            if (me().level === 1) { await go('hatch', 1); await q.use(LOC.hatch, 'the ladder', () => me().level === 0); }
            const foe = () => sdk.getNearbyNpcs().find(n => (n.id === NPC.young || n.id in WEAKNESS) && n.hp !== 0);
            if (!foe()) { await go('jossik', 2); await q.talk(NPC.jossik, 'Jossik'); await sdk.waitForCondition(() => !!foe(), 15_000); }
            for (let i = 0, quiet = 0, seen = 0; i < 500 && quiet < 12 && inside(); i++) {
                await q.eat(60); await prayMissiles(true);
                const n = foe();
                if (!n) { quiet++; if (sdk.getState()!.dialog.isOpen) await q.h.chat(); await sdk.waitForTicks(2); continue; }
                quiet = 0; if (n.id !== seen) { seen = n.id; console.log(`fighting ${n.id}, its hp ${n.hp}, mine ${me().hp}`); }
                const how = n.id === NPC.young ? 'melee' : WEAKNESS[n.id]!;
                if (how === 'melee') await bot.attack(n); else if (how !== 'wait') await bot.castSpell(n, how);
                await sdk.waitForTicks(how === 'melee' ? 4 : 3);
            }
            await prayMissiles(false);
        },
    });
}, { timeout: 120 * 60_000 });
