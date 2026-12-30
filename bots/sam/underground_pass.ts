import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import type { BotSDK } from '../../sdk';
import type { BotActions } from '../../sdk/actions';
import { findLongPath } from '../../sdk/pathfinding';
import { questing } from '../shared/quest';
import { router, spot as p, type Crossing, type Hop, type Spot } from '../shared/route';

// Underground Pass, the third of the four quests before the elf lands (clue 3564: Lord Iorwerth). Biohazard comes first.
// The caves are separate areas joined by CROSSINGS; travel() finds the way from wherever he stands, so a stopped run picks up again.
// The journal says how far he is. shortcut: no way back up from a fall, because at 99 Agility and Thieving nothing here fails; add the lower caves for a lower level.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/underground_pass.ts
//   status  read the journal and say what comes next      go  carry on to the end

export const ITEM = {
    coins: 995, law: 563, air: 556, shark: 385, bow: 841, arrow: 882, cloth: 1485, unlit: 598, lit: 942, tinder: 590, rope: 954, spade: 952, plank: 960, railing: 1486, horn: 1487, cat: 1491, doll: 1492,
    bucket: 1925, brew: 1501, ashes: 1502, dove: 1496, shadow: 1500, robeTop: 1035, robeBottom: 1033,
};
export const ORBS = [1481, 1482, 1483, 1484], BADGES = [1488, 1489, 1490], AMULETS = [1497, 1498, 1499];
export const NPC = { aemad: 590, lathas: 364, koftik: 972, koftikBridge: 973, koftikEnd: 976, boulder: 986, paladins: [988, 989, 990], nilhoof: 994, cat: 993, kalrag: 997, demons: [998, 999, 1000], monk: 1002 };
export const LOC = { mouth: 3213, cityGate: 2048, rock: 3309, rope: 3340, swing: 2276, lever: 3337, spear: 3234, spring: 3230, holds: 3365, furnace: 3294, orbTrap: 3339, well: 3264, cell: 3266, mud: 3216, ledge: 3238, railings: 3268, cage: 3267, pipe: 3237, horn: 3308,
    unicornDoor: 3219, bloodWell: 3305, templeDoor: 3220, down: 3222, up: 3223, bridge1: 3254, bridge2: 3255, witchDoor: 3270, witchChest: 3272, witchChestOpen: 3273, dove: 3351, chest: 3274, barrel: 3344, tomb: 3353, ibanDoor: 3334, pit: 3359, castleUp: 1722 };
export const JOURNAL = 9927;

export const AT = {
    bank: p(2615, 3332), castle: p(2572, 3296), aemad: p(2613, 3293), gateEast: p(2559, 3300), gateWest: p(2556, 3300), koftik: p(2437, 3315), camelot: p(2757, 3478),
    entry: p(2494, 9716), koftikBridge: p(2450, 9717), plank: p(2435, 9726), furnace: p(2453, 9682), well: p(2415, 9674), cage: p(2397, 9606), boulder: p(2396, 9594), horn: p(2370, 9603),
    paladins: p(2423, 9719), bloodWell: p(2372, 9718), nilhoof: p(2315, 9805), cat: p(2130, 4602, 1), witch: p(2158, 4567, 1), demons: [p(2122, 4562, 1), p(2134, 4565, 1), p(2132, 4554, 1)], chest: p(2136, 4577, 1), dove: p(2133, 4702, 1),
    kalrag: p(2355, 9911), spade: p(2574, 3331), bucket: p(2309, 9801), barrel: p(2326, 9799), tomb: p(2355, 9800), monks: p(2153, 4646, 1), ibanDoor: p(2145, 4647, 1), out: p(2482, 9607),
};
const ORB_AT = [p(2383, 9668), p(2386, 9677), p(2385, 9685), p(2416, 9698)];
/** Where he lands after a fall, and the rocks that lead out: under the trapped floor, then under the elf forest's four pitfalls. */
export const PITS = [{ ...p(2395, 9559), holds: 3365 }, ...[[2313, 9656], [2354, 9656], [2354, 9643], [2336, 9656]].map(([x, z]) => ({ ...p(x!, z!), holds: 3927 }))];

// ---- The way through (underground_pass.test.ts) ----
const rock = (x: number, z: number, axis: 'x' | 'z'): Crossing => ({ id: LOC.rock, x, z, a: axis === 'x' ? p(x + 1, z) : p(x, z + 1), b: axis === 'x' ? p(x - 1, z) : p(x, z - 1) });
const spear = (x: number, tz: number): Crossing => ({ id: LOC.spear, x, z: x > 2436 ? 9677 : 9675, a: p(x + 1, tz), b: p(x - 1, tz) });
const spring = (x: number, z: number, axis: 'x' | 'z'): Crossing => ({ id: LOC.spring, x, z, item: ITEM.plank, a: axis === 'x' ? p(x + 1, z) : p(x, z - 1), b: axis === 'x' ? p(x - 1, z) : p(x, z + 1) });
const bridge = (id: number, x: number, z: number, axis: 'x' | 'z'): Crossing => ({ id, x, z, a: axis === 'x' ? p(x - 1, z, 1) : p(x, z - 1, 1), b: axis === 'x' ? p(x + 3, z, 1) : p(x, z + 3, 1) });
export const CROSSINGS: Crossing[] = [
    rock(2478, 9721, 'x'), rock(2467, 9723, 'x'), rock(2460, 9720, 'z'),
    { id: LOC.rope, x: 2443, z: 9718, a: p(2446, 9721), b: p(2442, 9716), oneWay: true },
    { id: LOC.swing, x: 2460, z: 9699, item: ITEM.rope, a: p(2462, 9699), b: p(2466, 9699), oneWay: true },
    rock(2491, 9691, 'z'), rock(2482, 9679, 'x'),
    { id: 0, x: 0, z: 0, a: p(2477, 9677), b: p(2466, 9677), oneWay: true },   // the grid of trapped tiles: walkGrid()
    { id: LOC.lever, x: 2466, z: 9672, a: p(2466, 9673), b: p(2464, 9677), oneWay: true },
    spear(2443, 9677), spear(2440, 9677), spear(2435, 9676), spear(2432, 9676), spear(2430, 9676),
    spring(2408, 9674, 'x'), spring(2404, 9675, 'x'), spring(2401, 9675, 'x'), spring(2396, 9677, 'x'), spring(2393, 9676, 'x'), spring(2418, 9681, 'z'), spring(2418, 9685, 'z'), spring(2416, 9689, 'z'), spring(2406, 9719, 'x'), spring(2406, 9725, 'x'),
    { id: LOC.cell, x: 2393, z: 9655, a: p(2393, 9655), b: p(2393, 9654) },
    { id: LOC.mud, x: 2393, z: 9650, item: ITEM.spade, a: p(2393, 9651), b: p(2392, 9646), oneWay: true },
    { id: LOC.ledge, x: 2374, z: 9644, a: p(2375, 9644), b: p(2374, 9638), oneWay: true },
    { id: LOC.railings, x: 2380, z: 9619, a: p(2380, 9619), b: p(2381, 9619) }, { id: LOC.railings, x: 2404, z: 9620, a: p(2403, 9620), b: p(2404, 9620) },
    { id: LOC.pipe, x: 2417, z: 9605, a: p(2419, 9605), b: p(2412, 9605), oneWay: true },   // once the unicorn is dead it comes out further west, by the broken cage
    { id: LOC.unicornDoor, x: 2375, z: 9611, a: p(2375, 9610), b: p(2371, 9666), oneWay: true },
    { id: LOC.templeDoor, x: 2368, z: 9717, a: p(2369, 9716), b: p(2173, 4725, 1), oneWay: true },
    { id: LOC.down, x: 2150, z: 4545, a: p(2150, 4546, 1), b: p(2336, 9794) }, { id: LOC.down, x: 2112, z: 4729, a: p(2113, 4729, 1), b: p(2305, 9915) },
    bridge(LOC.bridge2, 2123, 4582, 'z'), bridge(LOC.bridge2, 2126, 4566, 'x'), bridge(LOC.bridge1, 2127, 4592, 'z'), bridge(LOC.bridge1, 2136, 4584, 'x'), bridge(LOC.bridge1, 2142, 4562, 'z'), bridge(LOC.bridge2, 2143, 4604, 'x'),
    bridge(LOC.bridge2, 2147, 4583, 'x'), bridge(LOC.bridge2, 2161, 4599, 'z'), bridge(LOC.bridge2, 2123, 4616, 'z'), bridge(LOC.bridge1, 2127, 4610, 'x'), bridge(LOC.bridge1, 2148, 4614, 'x'), bridge(LOC.bridge2, 2160, 4625, 'z'),
    bridge(LOC.bridge1, 2161, 4637, 'z'), bridge(LOC.bridge2, 2161, 4654, 'z'), bridge(LOC.bridge1, 2162, 4663, 'z'), bridge(LOC.bridge2, 2121, 4686, 'x'), bridge(LOC.bridge2, 2155, 4704, 'z'), bridge(LOC.bridge2, 2164, 4686, 'x'),
    bridge(LOC.bridge1, 2145, 4717, 'z'), bridge(LOC.bridge1, 2154, 4690, 'z'), bridge(LOC.bridge1, 2155, 4718, 'z'), bridge(LOC.bridge1, 2158, 4724, 'x'),
];
export const onGrid = (x: number, z: number) => x >= 2467 && x <= 2476 && z >= 9673 && z <= 9682;
export const inside = (s: Spot) => s.z > 9500 || (s.x >= 2112 && s.x < 2176 && s.z >= 4544 && s.z < 4736);
const TRAPS = new Set(CROSSINGS.filter(c => c.id === LOC.spear || c.id === LOC.spring).map(c => `${c.x},${c.id === LOC.spear ? c.a.z : c.z}`));
export const safe = (s: Spot) => inside(s) && !(!s.l && (TRAPS.has(`${s.x},${s.z}`) || onGrid(s.x, s.z)));
export const route = router(CROSSINGS, safe);

/** Rows of the grid (0-4) for its three columns: neighbours are at most one apart. */
export const rows = (before: number | undefined, bad: ReadonlySet<number>) => [2, 1, 3, 0, 4].filter(r => !bad.has(r) && (before === undefined || Math.abs(r - before) <= 1));

// ---- The journal ----
export type Step = 'king' | 'koftik' | 'orbs' | 'unicorn' | 'badges' | 'nilhoof' | 'doll' | 'parts' | 'iban' | 'report' | 'done';
/** The newest line decides: the old ones stay on the page. */
const LINES: [RegExp, Step][] = [
    [/QUEST COMPLETE/, 'done'], [/Throwing Iban's doll/i, 'report'], [/I have completed the doll/i, 'iban'], [/steal a doll and a book/i, 'parts'], [/I have met some dwarfs/i, 'doll'], [/After 'feeding' crests/i, 'nilhoof'],
    [/yet another well/i, 'badges'], [/After destroying four orbs/i, 'unicorn'], [/I managed to cross the bridge/i, 'orbs'], [/I have met Koftik/i, 'orbs'], [/asked me to meet a tracker/i, 'koftik'], [/I can start this quest/i, 'king'],
];
export function readJournal(text: string): Step {
    const hit = LINES.find(([re]) => re.test(text));
    if (!hit) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return hit[1];
}
/** What the doll still needs. */
export const missing = (text: string) => ([['shadow', /Collecting Shadow was tough/i], ['dove', /dove bones/i], ['blood', /Kalrag/], ['ashes', /burned Iban's tomb/i]] as const).filter(([, re]) => !re.test(text)).map(([part]) => part);

// ---- The bot ----
const GEAR = /^(rune (platebody|platelegs|full helm|kiteshield)|dragon longsword|amulet of (glory|strength|power).*|.*boots|climbing boots)$/i;
const BOWS = [ITEM.bow, 843];   // shortbow or oak shortbow
/** Getting about down there, for this quest and for Regicide, which comes back through. */
export function passing(bot: BotActions, sdk: BotSDK, route: (from: Spot, to: Spot) => Hop[] | null) {
    const q = questing(bot, sdk), { h, me, near, slot, held, last, dead, go, listen, use, talk, strip, take } = q;
    const here = () => p(me().worldX, me().worldZ, me().level as 0 | 1), at = (s: Spot, d: number) => me().level === s.l && near(s, d);
    const worn = (id: number) => sdk.getEquipment().some(e => e.id === id);
    const alive = () => { if (dead()) throw new Error(`DIED near ${h.pos()}`); };
    async function eat(below = 55) {
        alive();
        while (me().hp < below && held(ITEM.shark)) { await bot.eatFood(slot(ITEM.shark)!); alive(); }
        if (me().hp < 25) throw new Error(`out of food with ${me().hp} hitpoints at ${h.pos()}`);
    }
    /** Room for `n` more: things he is finished with go first, then food. */
    async function room(n: number, done: number[] = []) {
        for (let i = 0; i < 40 && h.freeSlots() < n; i++) {
            const it = sdk.getInventory().find(i => done.includes(i.id)) ?? slot(ITEM.shark);
            if (!it) throw new Error(`no room for ${n} more`);
            await sdk.sendDropItem(it.slot); await sdk.waitForTicks(2);
        }
    }
    async function wear(id: number) {
        for (let i = 0; i < 3 && !worn(id); i++) { if (!held(id)) throw new Error(`no item ${id} to wear`); await bot.equipItem(slot(id)!); }
        if (!worn(id)) throw new Error(`item ${id} is not on`);
    }
    /** Item on item until the first one is gone. */
    async function combine(a: number, b: number, what: string) {
        for (let i = 0; i < 4 && held(a); i++) { if (!held(b)) throw new Error(`no item ${b} for ${what}`); await sdk.sendUseItemOnItem(slot(a)!.slot, slot(b)!.slot); await sdk.waitForCondition(() => !held(a), 8_000).catch(() => {}); }
        if (held(a)) throw new Error(`${what} did not work: ${last()}`);
        await sdk.waitForTicks(1);
    }
    async function pickUp(id: number, spot: Spot, what: string, d = 2) {
        for (let i = 0; i < 12 && !held(id); i++) {
            await travel(spot, what, d);
            const g = sdk.getGroundItems().find(g => g.id === id);
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8);
        }
        if (!held(id)) throw new Error(`no ${what} at ${h.pos()}`);
    }
    // ---- Crossings ----
    async function shootBridge() {
        const weapon = sdk.getEquipment().find(e => /sword|whip|scimitar/i.test(e.name))?.id;
        if (!worn(ITEM.lit)) {
            if (!held(ITEM.lit)) {
                if (!held(ITEM.unlit)) {
                    if (!held(ITEM.cloth)) { await go(AT.koftikBridge, 'Koftik', 3); await talk(NPC.koftikBridge, 'Koftik', [/probably just litter/i]); }
                    await combine(ITEM.cloth, ITEM.arrow, 'the cloth on the arrow');
                }
                await combine(ITEM.unlit, ITEM.tinder, 'lighting the arrow');
            }
            await wear(ITEM.lit);
        }
        await wear(BOWS.find(id => held(id) || worn(id)) ?? ITEM.bow);
        await go(p(2446, 9721), 'the bridge', 1);
        await use(LOC.rope, 'the guide rope', () => me().worldX <= 2443);
        await sdk.waitForTicks(3);
        if (weapon) await wear(weapon);
    }
    const bad: Set<number>[] = [new Set(), new Set(), new Set()], good: number[] = [];
    /** Ten tiles of traps with one safe path. A wrong tile costs 15 hitpoints and a climb out, and what he learned is kept. */
    async function walkGrid() {
        const z = (r: number) => 9674 + 2 * r, fell = () => me().worldZ < 9600;
        const step = async (x: number, r: number) => {
            for (let i = 0; i < 4 && !fell() && !(me().worldX === x && me().worldZ === z(r)); i++) { await sdk.sendWalk(x, z(r)); await sdk.waitForCondition(() => fell() || (me().worldX === x && me().worldZ === z(r)), 5_000).catch(() => {}); }
            await sdk.waitForTicks(2);
            if (!fell() && !(me().worldX === x && me().worldZ === z(r))) throw new Error(`stuck on the grid at ${h.pos()}`);
            return !fell();
        };
        // He waits where only this column's row counts: 2475, then 2472, then 2468. He changes rows at 2473 and 2469, where two columns overlap.
        const wait = [2475, 2472, 2468], turn = [2477, 2473, 2469];
        for (let c = 0; c < 3; c++) {
            const r = good[c] ?? rows(good[c - 1], bad[c]!)[0];
            if (r === undefined) throw new Error(`no safe row left in column ${c}`);
            if (await step(turn[c]!, r) && await step(wait[c]!, r)) { good[c] = r; continue; }
            bad[c]!.add(r); console.log(`grid: column ${c} row ${r} is a trap, hp ${me().hp}`);
            await sdk.waitForTicks(4); await eat(60);
            return;   // travel() looks again from the pit
        }
        console.log(`grid: safe path ${good.join(', ')}`);
        await step(2466, good[2]!);
    }
    async function cross({ via, from, to }: Hop) {
        await eat();
        if (via.id === LOC.rope) return shootBridge();
        if (!via.id) { await go(from, 'the grid', 0); return walkGrid(); }
        await go(from, `crossing ${via.id} (${via.x}, ${via.z})`, 0);
        const start = here(), moved = () => at(to, 1) || Math.max(Math.abs(me().worldX - start.x), Math.abs(me().worldZ - start.z)) > 20 || me().level !== start.l;
        // Tunnels are climbed from the far end by another loc.
        const id = via.id === LOC.down && from === via.b ? LOC.up : via.id, [x, z] = id === LOC.up ? (via.x === 2150 ? [2336, 9793] : [2304, 9915]) : [via.x, via.z];
        const there = () => via.id === LOC.cell || via.id === LOC.railings ? me().worldX === to.x && me().worldZ === to.z : moved();
        for (let i = 0; i < 12 && !there(); i++) {   // the spring traps in the forest throw him back four times in ten
            alive();
            const it = via.item === undefined ? undefined : slot(via.item);
            if (via.item !== undefined && !it) throw new Error(`no item ${via.item} for crossing ${via.id} at ${h.pos()}`);
            await (it ? sdk.sendUseItemOnLoc(it.slot, x!, z!, id) : sdk.sendInteractLoc(x!, z!, id, 1));
            await listen(there, [/give it a go/i, /what happened/i]);
        }
        if (!there()) { await h.scan('crossing'); throw new Error(`stuck: crossing ${id} (${x}, ${z}) from ${h.pos()}: ${last()}`); }
        await sdk.waitForTicks(3); await h.chat();
    }
    async function travel(to: Spot, label: string, d = 2) {
        let falls = 0;
        for (let i = 0; i < 60; i++) {
            await eat();
            const pit = PITS.find(pit => near(pit, 3));
            if (pit && pit !== PITS[0] && ++falls > 1) throw new Error(`fell into the same pit again, hp ${me().hp}`);   // those jumps cannot fail, so something is wrong
            if (pit) await use(pit.holds, 'the pit', () => !near(pit, 3));   // he lands on the rocks he climbs, which the map calls solid
            const hops = route(here(), to);
            if (!hops) throw new Error(`no way to ${label} from ${h.pos()}`);
            if (!hops.length) break;
            await cross(hops[0]!);
        }
        await go(to, label, d);
    }

    /** The route finder does not know the gates of West Ardougne open for him since Biohazard. */
    async function cityGate(to: Spot, from: Spot) {
        const end = findLongPath(0, me().worldX, me().worldZ, to.x, to.z, 2000).at(-1);
        if (near(to, 3) || (end && Math.max(Math.abs(end.x - to.x), Math.abs(end.z - to.z)) <= 3)) return;
        await go(from, 'the city gate', 1);
        await use(LOC.cityGate, 'the city gate', () => from === AT.gateEast ? me().worldX <= 2556 : me().worldX >= 2559);
    }
    /** `extra` is [id, amount, must]; food makes way for it. */
    async function pack(extra: [number, number, boolean?][] = []) {
        await cityGate(AT.bank, AT.gateWest);
        await go(AT.bank, 'the bank', 3);
        await strip();
        for (const it of sdk.getBankItems().filter(i => GEAR.test(i.name))) await bot.withdrawItem(it, 1);
        await bot.closeBank();   // nothing can be put on while it is open
        for (const it of [...sdk.getInventory()]) await bot.equipItem(it);
        console.log(`wearing ${sdk.getEquipment().map(e => e.name).join(', ')}`);
        if (!sdk.getEquipment().some(e => /sword/i.test(e.name)) || !sdk.getEquipment().some(e => /platebody/i.test(e.name))) throw new Error('not dressed for the Pass');
        if (!(await bot.openBank()).success) throw new Error("the bank won't open");
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        await take(BOWS.find(id => sdk.getBankItems().some(i => i.id === id)) ?? ITEM.bow, 1); await take(ITEM.arrow, 5); await take(ITEM.tinder, 1); await take(ITEM.spade, 1, false); await take(ITEM.rope, 1, false); await take(ITEM.coins, 200); await take(ITEM.law, 2); await take(ITEM.air, 10); for (const [id, n, must] of extra) await take(id, n, must ?? true);
        await take(ITEM.shark, 18 - extra.reduce((a, [, n]) => a + n, 0));
        await bot.closeBank();
        if (!held(ITEM.spade)) {
            await go(AT.spade, 'the spade', 0);   // inside a house
            await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === ITEM.spade), 90_000).catch(() => {});
            const g = sdk.getGroundItems().find(g => g.id === ITEM.spade);
            if (g) await bot.pickupItem(g);
            if (!held(ITEM.spade)) throw new Error('no spade for the mud');
        }
        if (held(ITEM.rope)) return;
        await go(AT.aemad, "Aemad's shop", 3);
        const n = sdk.getNearbyNpcs().find(n => n.id === NPC.aemad);
        if (!n || !(await bot.openShop(n)).success) throw new Error("Aemad's shop won't open");
        await bot.buyFromShop(sdk.getState()!.shop.shopItems.find(i => i.id === ITEM.rope)!, 1);
        await bot.closeShop();
        if (!held(ITEM.rope)) throw new Error('no rope for the swamp');
    }

    async function seeKing() {
        if (me().level !== 1) { await go(AT.castle, 'the castle', 2); await use(LOC.castleUp, 'the stairs', () => me().level === 1); }
        await go(p(2578, 3294, 1), 'King Lathas', 3); await talk(NPC.lathas, 'King Lathas');
    }
    async function enter() {
        if (inside(here())) return;
        await cityGate(AT.koftik, AT.gateEast); await go(AT.koftik, 'the cave', 3);
        await use(LOC.mouth, 'the cave', () => inside(here()));
        await sdk.waitForTicks(2);
    }
    /** It lies past the first bridge, and the flat rocks beyond need it. */
    const pickUpPlank = async () => { if (!held(ITEM.plank)) { await room(1); await pickUp(ITEM.plank, AT.plank, 'plank'); } };
    return { ...q, here, at, worn, eat, room, wear, combine, pickUp, travel, pack, seeKing, enter, pickUpPlank, cityGate };
}

const main = () => runScript(async ({ bot, sdk }) => {
    const { h, me, near, slot, held, last, journal, use, talk, here, worn, eat, room, wear, combine, pickUp, travel, pack, seeKing, enter, pickUpPlank, cityGate, go } = passing(bot, sdk, route);
    const STEP = process.env.STEP ?? 'status', read = async () => readJournal(await journal(JOURNAL));
    async function fight(id: number, what: string, won: () => boolean) {
        for (let i = 0; i < 60 && !won(); i++) {
            await eat();
            const n = sdk.getNearbyNpcs().filter(n => n.id === id && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
            if (n && !me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => won() || me().hp < 55, 3_000).catch(() => {});
            const drop = sdk.getGroundItems().find(g => [...BADGES, ...AMULETS, ITEM.robeTop, ITEM.robeBottom].includes(g.id) && !held(g.id) && g.distance <= 6);
            if (drop) { await room(1); await bot.pickupItem(drop); }
        }
        if (!won()) throw new Error(`could not beat ${what}: ${last()}`);
        console.log(`beat ${what}, hp ${me().hp}`);
    }

    // ---- The quest ----
    const steps: Record<Exclude<Step, 'done'>, () => Promise<unknown>> = {
        king: async () => { await seeKing(); await h.climb('down'); await pack(); },
        koftik: async () => { if (!BOWS.some(held) || !sdk.getEquipment().length) await pack(); await cityGate(AT.koftik, AT.gateEast); await go(AT.koftik, 'Koftik', 3); await talk(NPC.koftik, 'Koftik', [/take my chances/i]); },
        orbs: async () => {
            await enter();
            const burnt = new Set<number>();
            await pickUpPlank();
            for (const [i, orb] of ORBS.entries()) if (!held(orb)) {
                if (i) { await room(1); await pickUp(orb, ORB_AT[i]!, `orb ${i + 1}`); continue; }
                await travel(ORB_AT[0]!, 'the first orb', 1); await room(1);
                await use(LOC.orbTrap, 'the trapped orb', () => held(orb) || /hear it resetting/i.test(last()), [/give it a go/i]);
                if (!held(orb)) burnt.add(orb);
            }
            await travel(AT.furnace, 'the furnace', 1);
            for (const orb of ORBS) if (!burnt.has(orb)) { await use(LOC.furnace, 'the furnace', () => !held(orb), [], orb); await sdk.waitForTicks(4); }
            await travel(AT.well, 'the well', 0);
            await use(LOC.well, 'the well', () => near(p(2423, 9660), 3));
        },
        unicorn: async () => {
            if (!route(here(), AT.bloodWell)) {
                await travel(p(2419, 9605), 'the pipe', 0);
                await travel(AT.cage, 'the cage', 1);
                for (let i = 0; i < 5 && !held(ITEM.railing); i++) {
                    await room(1);
                    const l = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.cage);
                    if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 2);
                    await sdk.waitForCondition(() => held(ITEM.railing), 6_000).catch(() => {});
                }
                for (let i = 0; i < 5 && me().worldX > 2390; i++) {
                    const b = sdk.getNearbyNpcs().find(n => n.id === NPC.boulder);
                    if (!held(ITEM.railing) || !b) throw new Error(`no railing or no boulder at ${h.pos()}`);
                    await sdk.sendUseItemOnNpc(slot(ITEM.railing)!.slot, b.index);
                    await sdk.waitForCondition(() => me().worldX <= 2390, 10_000).catch(() => {});
                }
                await sdk.waitForTicks(3); await h.chat();
            }
            if (!held(ITEM.horn) && route(here(), AT.horn)) { await travel(AT.horn, 'the broken cage', 1); await room(1); await use(LOC.horn, 'the broken cage', () => held(ITEM.horn)); }
            // Until he reads the well, the journal looks the same as before the unicorn.
            await travel(AT.bloodWell, 'the well of blood', 1);
            await use(LOC.bloodWell, 'the inscription', () => /It reads/i.test(h.messages().slice(-6).join(' ')));
            await sdk.waitForTicks(3); await bot.closeInterface();
        },
        badges: async () => {
            await room(3, [ITEM.rope, ITEM.bow, ITEM.arrow, ITEM.railing]);
            for (const [i, id] of NPC.paladins.entries()) if (!held(BADGES[i]!)) { await travel(AT.paladins, 'the paladins', 3); await fight(id, `paladin ${i + 1}`, () => held(BADGES[i]!)); }
            await travel(AT.bloodWell, 'the well of blood', 1);
            for (const id of [...BADGES, ITEM.horn]) if (held(id)) { await use(LOC.bloodWell, 'the well of blood', () => !held(id), [], id); await sdk.waitForTicks(2); }
            await travel(p(2173, 4725, 1), 'the temple door', 3);
        },
        nilhoof: async () => { await room(4, [ITEM.rope, ITEM.bow, ITEM.arrow, ITEM.railing, ITEM.plank, ITEM.spade]); await travel(AT.nilhoof, 'Nilhoof', 2); await talk(NPC.nilhoof, 'Nilhoof'); await sdk.waitForTicks(4); await h.chat(); },
        doll: async () => {
            await room(5, [ITEM.rope, ITEM.bow, ITEM.arrow, ITEM.railing, ITEM.plank, ITEM.spade]);
            for (let i = 0; i < 8 && !held(ITEM.cat); i++) {
                await travel(AT.cat, 'the cat', 3);
                const c = sdk.getNearbyNpcs().find(n => n.id === NPC.cat);
                if (c) await sdk.sendInteractNpc(c.index, 1);
                await sdk.waitForCondition(() => held(ITEM.cat), 6_000).catch(() => {});
            }
            await travel(AT.witch, "the witch's door", 1);
            await use(LOC.witchDoor, "the witch's door", () => !held(ITEM.cat) || /busy playing/i.test(sdk.getDialog()?.text ?? ''), [], ITEM.cat);
            await sdk.waitForTicks(7);
            await use(LOC.witchDoor, "the witch's door", () => me().worldX <= 2157);
            await sdk.waitForTicks(4);
            for (let i = 0; i < 5 && !held(ITEM.doll); i++) {
                const l = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.witchChest || l.id === LOC.witchChestOpen);
                if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1);
                await sdk.waitForCondition(s => s.dialog.isOpen || held(ITEM.doll), 6_000).catch(() => {});
                await h.chat(); await sdk.waitForTicks(3); await h.chat();
            }
            if (!held(ITEM.doll)) throw new Error(`no doll in the chest: ${last()}`);
            await use(LOC.witchDoor, "the witch's door", () => me().worldX >= 2158);
        },
        parts: async () => {
            if (near(AT.witch, 3) && me().worldX <= 2157) await use(LOC.witchDoor, "the witch's door", () => me().worldX >= 2158);   // stopped inside her house last time
            if (!held(ITEM.doll)) { await travel(AT.nilhoof, 'Nilhoof', 2); await talk(NPC.nilhoof, 'Nilhoof'); }
            const part = missing(await journal(JOURNAL))[0];
            console.log(`the doll needs ${part}`);
            if (part === 'shadow') {
                if (!held(ITEM.shadow)) {
                    await room(3);
                    for (const [i, id] of [998, 999, 1000].entries()) if (!held(AMULETS[i]!)) { await travel(AT.demons[i]!, `demon ${i + 1}`, 4); await fight(id, `demon ${i + 1}`, () => held(AMULETS[i]!)); }
                    await travel(AT.chest, 'the chest', 1);
                    await use(LOC.chest, 'the chest', () => held(ITEM.shadow));
                }
                await combine(ITEM.shadow, ITEM.doll, "Iban's shadow");
            } else if (part === 'dove') {
                if (!held(ITEM.dove)) { await room(1); await travel(AT.dove, 'the cage', 1); await use(LOC.dove, 'the cage', () => held(ITEM.dove)); await sdk.waitForTicks(4); }
                await combine(ITEM.dove, ITEM.doll, "Iban's dove");
            } else if (part === 'blood') {
                const done = () => /smells horrific/i.test(h.messages().slice(-6).join(' '));
                await travel(AT.kalrag, 'Kalrag', 6); await fight(NPC.kalrag, 'Kalrag', done);
            } else if (part === 'ashes') {
                if (!held(ITEM.ashes)) {
                    if (!held(ITEM.brew)) {
                        if (!held(ITEM.bucket)) { await room(1); await pickUp(ITEM.bucket, AT.bucket, 'bucket', 0); }   // in the hut: two tiles off could be outside its wall
                        await travel(AT.barrel, 'the barrel', 1); await use(LOC.barrel, 'the barrel', () => held(ITEM.brew), [], ITEM.bucket);
                    }
                    await travel(AT.tomb, 'the tomb', 1);
                    await use(LOC.tomb, 'the tomb', () => !held(ITEM.brew), [], ITEM.brew);
                    await use(LOC.tomb, 'the tomb', () => held(ITEM.ashes), [], ITEM.tinder);
                }
                await combine(ITEM.ashes, ITEM.doll, "Iban's ashes");
            }
        },
        iban: async () => {
            if (!held(ITEM.doll)) { await travel(AT.nilhoof, 'Nilhoof', 2); await talk(NPC.nilhoof, 'Nilhoof'); }
            const have = (id: number) => held(id) || worn(id);
            if (!have(ITEM.robeTop) || !have(ITEM.robeBottom)) { await travel(AT.monks, 'the monks', 4); await room(2); await fight(NPC.monk, 'a monk', () => have(ITEM.robeTop) && have(ITEM.robeBottom)); }
            await travel(AT.ibanDoor, "Iban's door", 1);
            await eat(90);
            const others = () => sdk.getEquipment().filter(e => e.id !== ITEM.robeTop && e.id !== ITEM.robeBottom);
            await room(others().length + 1);
            for (const e of others()) await bot.unequipItem(e);
            await wear(ITEM.robeTop); await wear(ITEM.robeBottom);
            await use(LOC.ibanDoor, "Iban's door", () => me().worldX <= 2142);
            const out = () => me().worldZ > 9500;
            for (let i = 0; i < 25 && !out(); i++) {
                await eat(45);
                if (held(ITEM.doll)) await sdk.sendUseItemOnLoc(slot(ITEM.doll)!.slot, 2136, 4647, LOC.pit);
                await sdk.waitForCondition(() => out() || me().hp < 45, held(ITEM.doll) ? 5_000 : 15_000).catch(() => {});
            }
            if (!out()) throw new Error(`the doll is not in the pit: ${last()}`);
            await sdk.waitForTicks(3);
        },
        report: async () => {
            if (inside(here())) { for (let i = 0; i < 8 && !near(AT.camelot, 15); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(() => near(AT.camelot, 15), 5_000).catch(() => {}); } }
            await seeKing(); await sdk.waitForTicks(4); await bot.closeInterface();
        },
    };
    await bot.closeInterface();
    let step = await read();
    console.log(`next: ${step} | ${h.pos()} hp ${me().hp} | ${sdk.getInventory().map(i => i.name).join(', ')}`);
    if (STEP !== 'go') return;
    for (let same = 0; step !== 'done';) {
        if (step !== 'king' && step !== 'koftik' && step !== 'report') await enter();
        await steps[step]();
        const now = await read();
        same = now === step ? same + 1 : 0;
        console.log(`done: ${step}, next: ${now} | ${h.pos()} hp ${me().hp}, ${sdk.getInventory().filter(i => i.id === ITEM.shark).length} sharks`);
        if (same > (step === 'parts' ? 4 : 1)) throw new Error(`no progress on ${step}: ${last()}`);
        step = now;
    }
    console.log(`QUEST DONE | ${h.pos()}`);
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
