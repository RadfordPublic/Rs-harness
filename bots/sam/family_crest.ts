import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Family Crest, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/family_crest.ts      without STEP it only says what comes next
const JOURNAL = 7357;
const ITEM = { antipoison: 175, bigNet: 305, harpoon: 311, shrimp: 315, salmon: 329, rawTuna: 359, tuna: 361, rawBass: 363, bass: 365, rawSword: 371, sword: 373, shark: 385, ore: 446, fire: 554, water: 555, air: 556, earth: 557, death: 560, law: 563,
    ring: 773, necklace: 774, crest1: 779, crest2: 780, crest3: 781, crest: 782, coins: 995, pick: 1275, ringMould: 1592, neckMould: 1597, ruby: 1603, uncut: 1619, chisel: 1755, bar: 2365 };
const NPC = { trader: 540, avan: 663, dimintheis: 664, boot: 665, caleb: 666, chronozon: 667, johnathon: 668 };
const LOC = { cityGate: 2048, stairsUp: 1725, ladderDown: 1754, stairsDown: 1726, gold: 2099, gate: 2432 };
/** Each lever shows as one of two locs, but only its message says which way it stands. */
export const LEVER = { north: { x: 2722, z: 9710, at: { x: 2722, z: 9709 } }, south: { x: 2724, z: 9669, at: { x: 2724, z: 9670 } }, room: { x: 2722, z: 9718, at: { x: 2722, z: 9717 } } };
/** Locked doors, with the tiles either side and the levers that open them (`room` matters only for the gold). */
export const DOOR = {
    bothUp: { id: 2427, x: 2719, z: 9671, out: { x: 2719, z: 9672 }, in: { x: 2719, z: 9671 }, north: true, south: true },
    northUp: { id: 2429, x: 2722, z: 9671, out: { x: 2722, z: 9672 }, in: { x: 2722, z: 9671 }, north: true, south: false },
    room: { id: 2431, x: 2723, z: 9711, out: { x: 2723, z: 9710 }, in: { x: 2723, z: 9711 }, north: false, south: true },
    gold: { id: 2430, x: 2727, z: 9690, out: { x: 2727, z: 9690 }, in: { x: 2728, z: 9690 }, north: true, south: false },
};
const AT = {
    ardougne: { x: 2655, z: 3283 }, gateEast: { x: 2559, z: 3300 }, gateWest: { x: 2556, z: 3300 }, chadwell: { x: 2464, z: 3286 }, varrockBank: { x: 3253, z: 3420 }, aubury: { x: 3253, z: 3401 }, dimintheis: { x: 3278, z: 3403 },
    caleb: { x: 2818, z: 3452 }, harry: { x: 2834, z: 3444 }, spots: { x: 2848, z: 3428 }, range: { x: 2817, z: 3443 }, trader: { x: 3287, z: 3211 }, avan: { x: 3294, z: 3284 }, mineStairs: { x: 3061, z: 3377 }, boot: { x: 2966, z: 9811 },
    cave: { x: 2696, z: 3283 }, rocks: { x: 2736, z: 9689 }, dommik: { x: 3321, z: 3193 }, furnace: { x: 3275, z: 3186 }, inn: { x: 3284, z: 3495 }, johnathon: { x: 3279, z: 3502 }, trapdoor: { x: 3097, z: 3469 }, lair: { x: 3088, z: 9940 }, edgeville: { x: 3094, z: 3491 },
};
const RUNES: [number, number][] = [[ITEM.law, 12], [ITEM.air, 150], [ITEM.fire, 60], [ITEM.water, 40], [ITEM.coins, 5000]];
const PARTS = [ITEM.crest, ITEM.crest1, ITEM.crest2, ITEM.crest3, ITEM.ring, ITEM.necklace, ITEM.bar, ITEM.ore];

export type Step = 'start' | 'caleb' | 'fish' | 'where' | 'trader' | 'avan' | 'boot' | 'gold' | 'johnathon' | 'cure' | 'demon';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/lost his piece of the family crest to a demon/i, 'demon'], [/I found Johnathon looking very ill/i, 'cure'], [/final crest piece is with/i, 'johnathon'],
        [/if I can bring him a ruby/i, 'gold'], [/find a dwarf named Boot/i, 'boot'], [/Gem Trader told me/i, 'avan'], [/told me his brother Avan/i, 'trader'], [/I have one crest piece/i, 'where'],
        [/will let me have his piece/i, 'fish'], [/find his son Caleb/i, 'caleb'], [/I can start this quest/i, 'start'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return step;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, slot, held, last, go, use, talk, tele } = q;
    const many = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const level = (n: number) => () => me().level === n;
    const west = async () => { if (me().worldZ > 6000 || me().worldX > 2900 || me().worldX < 2300) await tele('camelot'); };
    const packed = () => many(ITEM.law) >= 2 && many(ITEM.air) >= 15 && many(ITEM.fire) >= 1;

    // ---- Fish for Caleb ----
    async function catchOne(raw: number, op: RegExp, other: RegExp) {
        const keep = new Set([...sdk.getInventory().map(i => i.id), raw]);
        await go(AT.spots, 'the fishing spots', 8);
        for (let i = 0; i < 60 && !held(raw); i++) {
            for (const junk of sdk.getInventory().filter(i => !keep.has(i.id))) { await sdk.sendDropItem(junk.slot); await sdk.waitForTicks(1); }
            const spot = sdk.getNearbyNpcs().filter(n => /fishing spot/i.test(n.name) && n.reachable !== false && [op, other].every(r => n.optionsWithIndex.some(o => r.test(o.text)))).sort((a, b) => a.distance - b.distance)[0];
            if (!spot) { await sdk.waitForTicks(5); continue; }
            const before = sdk.getInventory().length;
            await sdk.sendInteractNpc(spot.index, spot.optionsWithIndex.find(o => op.test(o.text))!.opIndex);
            await sdk.waitForCondition(s => s.inventory.length > before, 20_000).catch(() => {});
        }
        if (!held(raw)) throw new Error(`no fish ${raw}: ${last()}`);
    }
    async function cooked(raw: number, done: number, op: RegExp, other: RegExp) {
        for (let i = 0; i < 4 && !held(done); i++) {
            if (!held(raw)) await catchOne(raw, op, other);
            await go(AT.range, 'the range', 2);
            const range = (await sdk.scanNearbyLocs(6)).find(l => /^range$/i.test(l.name));
            if (!range) throw new Error('no range');
            await sdk.sendUseItemOnLoc(slot(raw)!.slot, range.x, range.z, range.id);
            await sdk.waitForCondition(s => s.dialog.isOpen || !held(raw), 6_000).catch(() => {}); await h.chat();
            await sdk.waitForCondition(() => !held(raw), 6_000).catch(() => {});
        }
        if (!held(done)) throw new Error(`could not cook ${done}`);
    }

    // ---- The levers ----
    async function pull(which: keyof typeof LEVER, up: boolean) {
        const { x, z, at } = LEVER[which], want = up ? /lever is now up/i : /lever is now down/i;
        await go(at, `the ${which} lever`, 1);
        for (let i = 0; i < 4; i++) {
            const lever = (await sdk.scanNearbyLocs(6)).find(l => l.x === x && l.z === z);
            if (!lever) throw new Error(`no ${which} lever`);
            await sdk.sendInteractLoc(x, z, lever.id, 1); await sdk.waitForTicks(4);
            if (want.test(last().split(/(?=The lever)/).at(-1)!)) { console.log(`${which} lever ${up ? 'up' : 'down'}`); return; }
        }
        throw new Error(`the ${which} lever won't go ${up ? 'up' : 'down'}: ${last()}`);
    }
    async function through(door: keyof typeof DOOR, way: 'in' | 'out') {
        const d = DOOR[door], from = d[way === 'in' ? 'out' : 'in'], to = d[way], there = () => (d.in.x === d.out.x ? Math.sign(me().worldZ - from.z) === Math.sign(to.z - from.z) : Math.sign(me().worldX - from.x) === Math.sign(to.x - from.x));
        for (let i = 0; i < 4 && !there(); i++) {
            await go(from, `the ${door} door`, 0);
            await sdk.sendInteractLoc(d.x, d.z, d.id, 1); await sdk.waitForCondition(there, 5_000).catch(() => {});
        }
        if (!there()) throw new Error(`the ${door} door stays shut: ${last()}`);
    }
    async function mine() {
        await west();
        await go(AT.cave, 'the cave ladder', 2); await use(LOC.ladderDown, 'the cave ladder', () => me().worldZ > 6000);
        await pull('north', true); await pull('north', false); await pull('north', true);   // known from here on
        await go(DOOR.northUp.out, 'the south room', 1);
        await sdk.sendInteractLoc(DOOR.northUp.x, DOOR.northUp.z, DOOR.northUp.id, 1);
        await sdk.waitForCondition(() => me().worldZ <= 9671, 5_000).catch(() => {});
        if (me().worldZ > 9671) await through('bothUp', 'in');   // the south lever was left up
        await pull('south', true); await through('bothUp', 'out');
        await pull('north', false); await through('room', 'in'); await pull('room', true); await through('room', 'out');
        await pull('north', true); await through('bothUp', 'in'); await pull('south', false); await through('northUp', 'out');
        await through('gold', 'in');
        for (let i = 0; i < 40 && many(ITEM.ore) + many(ITEM.bar) < 2; i++) {
            await q.eat();
            await go(AT.rocks, 'the gold rocks', 8);
            const rock = (await sdk.scanNearbyLocs(12)).filter(l => l.id === LOC.gold).sort((a, b) => a.distance - b.distance)[0], before = many(ITEM.ore);
            if (!rock) { await sdk.waitForTicks(8); continue; }
            await sdk.sendInteractLoc(rock.x, rock.z, rock.id, 1);
            await sdk.waitForCondition(() => many(ITEM.ore) > before, 12_000).catch(() => {});
        }
        if (many(ITEM.ore) + many(ITEM.bar) < 2) throw new Error(`no perfect gold: ${last()}`);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            await west();
            await q.pack(AT.ardougne, [...RUNES, [ITEM.death, 40], [ITEM.shrimp, 1], [ITEM.pick, 1], [ITEM.chisel, 1], [ITEM.uncut, 2], [ITEM.antipoison, 1], [ITEM.shark, 6]]); await q.dress();
            if (!held(ITEM.salmon)) {
                const inside = () => me().worldX <= 2556;
                await go(AT.gateEast, 'the city gate', 1); await use(LOC.cityGate, 'the city gate', inside);
                await q.buy(ITEM.salmon, 1, AT.chadwell, /^chadwell$/i, /^salmon$/i);
            }
            await tele('varrock'); await q.buy(ITEM.earth, 60, AT.aubury, /^aubury$/i, /^earth rune$/i);
            await go(AT.dimintheis, 'Dimintheis', 2); await talk(NPC.dimintheis, 'Dimintheis', [/where is this crest/i, /I will help you/i, /live in a dump/i]);
        },
        caleb: async () => { if (!near(AT.caleb, 200)) await tele('camelot'); await go(AT.caleb, 'Caleb', 2); await talk(NPC.caleb, 'Caleb', [/are you Caleb/i, /have your bit/i, /I will get those/i]); },
        fish: async () => {
            if (!near(AT.caleb, 200)) await tele('camelot');
            if (![ITEM.salmon, ITEM.shrimp].every(held)) throw new Error('the salmon or the shrimp is missing');
            if (![ITEM.tuna, ITEM.sword, ITEM.bass].every(held)) {
                await q.buy(ITEM.harpoon, 1, AT.harry, /^harry$/i, /^harpoon$/i); await q.buy(ITEM.bigNet, 1, AT.harry, /^harry$/i, /^big fishing net$/i);
                await cooked(ITEM.rawTuna, ITEM.tuna, /^harpoon$/i, /^cage$/i); await cooked(ITEM.rawSword, ITEM.sword, /^harpoon$/i, /^cage$/i); await cooked(ITEM.rawBass, ITEM.bass, /^net$/i, /^harpoon$/i);
                for (const id of [ITEM.harpoon, ITEM.bigNet]) { await sdk.sendDropItem(slot(id)!.slot); await sdk.waitForTicks(2); }
            }
            await go(AT.caleb, 'Caleb', 2); await talk(NPC.caleb, 'Caleb', [/happened to the rest/i]);
        },
        where: async () => { if (!near(AT.caleb, 200)) await tele('camelot'); await go(AT.caleb, 'Caleb', 2); await talk(NPC.caleb, 'Caleb', [/happened to the rest/i]); },
        trader: async () => { if (me().worldX < 3150) await tele('varrock'); await go(AT.trader, 'the gem trader', 3); await talk(NPC.trader, 'the gem trader', [/Avan Fitzharmon/i]); },
        avan: async () => { if (me().worldX < 3150) await tele('varrock'); await go(AT.avan, 'Avan', 3); await talk(NPC.avan, 'Avan', [/named Avan/i]); },
        boot: async () => {
            if (me().worldZ < 6000) { await tele('falador'); await go(AT.mineStairs, 'the dwarven mine', 2); if (!(await h.climb('down')) || me().worldZ < 6000) throw new Error('could not get into the dwarven mine'); }
            await go(AT.boot, 'Boot', 3); await talk(NPC.boot, 'Boot', [/high quality gold/i]);
        },
        gold: async () => {
            if (!held(ITEM.ring) || !held(ITEM.necklace)) {
                if (many(ITEM.ore) + many(ITEM.bar) + many(ITEM.ring) + many(ITEM.necklace) < 2) await mine();
                await tele('varrock');
                await q.buy(ITEM.ringMould, 1, AT.dommik, /^dommik$/i, /^ring mould$/i); await q.buy(ITEM.neckMould, 1, AT.dommik, /^dommik$/i, /^necklace mould$/i);
                for (let i = 0; i < 4 && held(ITEM.uncut); i++) { const n = many(ITEM.uncut); await sdk.sendUseItemOnItem(slot(ITEM.chisel)!.slot, slot(ITEM.uncut)!.slot); await sdk.waitForCondition(s => s.dialog.isOpen || many(ITEM.uncut) < n, 5_000).catch(() => {}); await h.chat(); }
                await go(AT.furnace, 'the furnace', 2);
                for (let i = 0; i < 6 && held(ITEM.ore); i++) {
                    const f = sdk.findNearbyLoc(/furnace/i), n = many(ITEM.ore);
                    if (!f) throw new Error('no furnace');
                    await sdk.sendUseItemOnLoc(slot(ITEM.ore)!.slot, f.x, f.z, f.id); await sdk.waitForCondition(() => many(ITEM.ore) < n, 8_000).catch(() => {}); await h.chat();
                }
                for (const [id, product] of [[ITEM.ring, 'ring'], [ITEM.necklace, 'necklace']] as const) if (!held(id)) {
                    const r = await bot.craftJewelry({ product, gem: 'ruby', barPattern: /gold bar/i });
                    await sdk.waitForCondition(() => held(id), 6_000).catch(() => {});
                    if (!held(id)) throw new Error(`no perfect ${product}: ${r.message}`);
                }
            }
            await go(AT.avan, 'Avan', 3); await talk(NPC.avan, 'Avan');
        },
        johnathon: () => johnathon(),
        cure: async () => {
            await johnathon(false);
            if (!held(ITEM.antipoison)) throw new Error('no antipoison');
            for (let i = 0; i < 4 && held(ITEM.antipoison); i++) {
                const n = sdk.getNearbyNpcs().find(n => n.id === NPC.johnathon);
                if (n) await bot.useItemOnNpc(slot(ITEM.antipoison)!, n);
                await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {}); await h.chat([/on my way now/i, /hard to defeat/i]);
            }
        },
        demon: async () => {
            if (me().level === 1 && near(AT.johnathon, 20)) await use(LOC.stairsDown, 'the inn stairs', level(0));
            if (!held(ITEM.crest) && !held(ITEM.crest3)) await chronozon();
            if (!held(ITEM.crest)) await q.mix(ITEM.crest3, held(ITEM.crest1) ? ITEM.crest1 : ITEM.crest2, ITEM.crest);
            await tele('varrock'); await go(AT.dimintheis, 'Dimintheis', 2); await talk(NPC.dimintheis, 'Dimintheis');
        },
    });

    async function johnathon(say = true) {
        if (me().level === 0) { if (!near(AT.inn, 60)) await tele('varrock'); await go(AT.inn, 'the Jolly Boar', 2); await use(LOC.stairsUp, 'the inn stairs', level(1)); }
        await go(AT.johnathon, 'Johnathon', 3);
        if (say) await talk(NPC.johnathon, 'Johnathon');
    }
    async function chronozon() {
        const poisoned = () => sdk.getState()!.gameMessages.filter(m => /you have been poisoned/i.test(m.text)).reduce((t, m) => Math.max(t, m.tick), 0);
        let cured = 0;
        const cure = async (sure = false) => { const p = sdk.findInventoryItem(/^antipoison\(\d\)$/i); if (p && (sure || poisoned() > cured)) { cured = sdk.getState()!.tick; await sdk.sendUseItem(p.slot); await sdk.waitForTicks(2); } };
        if (me().worldZ > 6000 && many(ITEM.shark) < 5) await tele('varrock');
        if (me().worldZ < 6000) {
            if (many(ITEM.death) < 15 || many(ITEM.shark) < 5 || !packed()) await q.pack(AT.varrockBank, [...RUNES, [ITEM.death, 40], [ITEM.earth, 40], [ITEM.antipoison, 1], [ITEM.shark, 16]], PARTS);
            if (me().hp < 99) { await cure(true); await q.eat(80); }
            await go(AT.trapdoor, 'the Edgeville trapdoor', 2);
            for (let i = 0; i < 4 && me().worldZ < 6000; i++) { const t = sdk.findNearbyLoc(/trapdoor/i); if (t) await bot.interactLoc(t, /climb/i.test(t.optionsWithIndex.map(o => o.text).join()) ? /climb/i : 1); await sdk.waitForCondition(() => me().worldZ > 6000, 4_000).catch(() => {}); }
        }
        await go(AT.lair, "Chronozon's lair", 5);
        const demon = () => sdk.getNearbyNpcs().filter(n => n.id === NPC.chronozon && n.hp !== 0)[0];
        await sdk.waitForCondition(() => !!demon(), 60_000).catch(() => {});
        for (const spell of [Spells.WIND_BLAST, Spells.WATER_BLAST, Spells.EARTH_BLAST, Spells.FIRE_BLAST]) for (let i = 0, hit = false; !hit; i++) {
            if (i > 40) throw new Error(`spell ${spell} never landed: ${last()}`);
            await q.eat(); await cure();
            const n = demon(), t = sdk.getState()!.tick;
            if (!n) { await sdk.waitForTicks(5); continue; }
            if (n.distance > 2) await bot.attack(n);   // from further off he never comes over, and the spiders take his place
            await bot.castSpell(n, spell);
            hit = await sdk.waitForCondition(s => s.gameMessages.some(m => m.tick >= t && /weakens/i.test(m.text)), 5_000).then(() => true, () => false);
            if (hit || !/already under attack/i.test(last())) continue;   // one fight at a time here, and the spiders got in first
            const spider = sdk.getNearbyNpcs().filter(n => /^poison spider$/i.test(n.name) && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
            if (!spider) continue;
            await bot.attack(spider);
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === spider.index && n.hp !== 0), 20_000).catch(() => {});
        }
        const crest = () => sdk.getGroundItems().find(g => g.id === ITEM.crest3);
        await q.fight(NPC.chronozon, 'Chronozon', () => !!crest());
        while (h.freeSlots() < 1) { await sdk.sendDropItem(slot(ITEM.shark)!.slot); await sdk.waitForTicks(2); }
        for (let i = 0; i < 5 && !held(ITEM.crest3); i++) { const c = crest(); if (c) await bot.pickupItem(c); }
        if (!held(ITEM.crest3)) throw new Error('the last crest piece got away');
    }
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
