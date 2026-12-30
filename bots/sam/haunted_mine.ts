import { runScript } from '../../sdk/runner';
import { morytania } from '../shared/morytania';
import { questing } from '../shared/quest';

// Haunted Mine, start to finish (after Priest in Peril). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/haunted_mine.ts
const JOURNAL = 11857, SHARK = 385, START_CART = 11708;
const ID = { law: 563, air: 556, fire: 554, chisel: 1755, fungus: 4075, liftKey: 4078, key: 4077, shard: 4082 };
const NPC = { zealot: 1528, ghost: 1540, faded: 1541, key: 1543, cart: 1545, cart2: 1548 };
const LOC = { swampGate: 3506, cart: 4918, side: 4913, backOut: 4921, rear: 4915, rearOut: 4922, back: 4914, valve: 4924, lift: [4937, 4938, 4940], dark: 4971, light: 4973, bossDoor: 4962, doors: [4963, 4964], panel: 4949, puzzleCart: 4974, fungus: [4932, 4933], crystals: [4926, 4927, 4928] };
/** The ladders keep his place on the map square and only change the square: [id, from the side he comes, square he lands in]. */
const LADDER = { a1: [4965, 3413, 9634], a2: [4969, 2797, 4598], toCart: [4967, 2710, 4539], fromCart: [4968, 2774, 4539], toValve: [4967, 2732, 4528], b1: [4965, 3422, 9624], b2: [4969, 2798, 4568], b3: [4967, 2725, 4487], b3up: [4968, 2789, 4487], b2up: [4970, 2734, 4502], b1up: [4966, 2782, 4568] } as const;
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    swampGate: [0, 3425, 3485, 3444, 3459], zealot: [0, 3444, 3457, 3444, 3257], cart: [0, 3444, 3257, 3446, 3236], side: [0, 3444, 3236, 3441, 3232], backOut: [0, 3436, 9637, 3405, 9631], rear: [0, 3429, 3233, 3428, 3225], back: [0, 3428, 3225, 3429, 3233], rearOut: [0, 3422, 9624, 3409, 9623],
    fungus: [0, 2725 + 64, 4487, 2783, 4494], cartIn: [0, 2783, 4494, 2779, 4506], panel: [0, 2779, 4506, 2769, 4521], levers: [0, 2769, 4521, 2786, 4516], levers2: [0, 2769, 4521, 2769, 4532], cartOut: [0, 2774, 4539, 2773, 4537], valve: [0, 2796, 4528, 2807, 4496], lift: [0, 2807, 4496, 2806, 4493],
    dark: [0, 2725, 4452, 2745, 4436], key: [0, 2811, 4454, 2789, 4454], lightB: [0, 2789, 4454, 2811, 4453], darkWest: [0, 2750, 4437, 2691, 4437], doors: [0, 2758, 4454, 2773, 4451], crystal: [0, 2773, 4449, 2787, 4429],
} as const;
type Place = keyof typeof WALKS;

/** The switches that matter, by their letters. The cart comes back with B on and D and A off; with A on too, C and J decide. */
export type Points = { a: boolean; b: boolean; c: boolean; d: boolean; j: boolean };
export type Ride = 'sunk' | 'back' | 'through';
export const LEVERS: Record<keyof Points, number> = { b: 4950, a: 4951, c: 4952, d: 4953, j: 4956 };
/** Which lever to pull next: B, D and A through every setting until the cart comes back, then A on, and C and J through theirs. */
export function nextLever(found: boolean, pulls: number): keyof Points {
    const gray = [0, 1, 0, 2, 0, 1, 0][pulls % 7]!;
    return found ? (pulls === 0 ? 'a' : (['c', 'j', 'c', 'j'] as const)[(pulls - 1) % 4]!) : (['b', 'a', 'd'] as const)[gray]!;
}

/** The tunnel to ladder b3: a cart runs up and down x 2727 from z 4491 to 4509 and knocks back whoever is on the rails, so he goes from alcove to alcove. */
export const PASSAGE: [number, number][] = [[2728, 4510], [2728, 4503], [2726, 4496], [2728, 4490]];
/** The same on the way to the valve, where the cart only has x 2739 from z 4528 to 4531: he crosses when it has just got to the far end. */
export const SHORT: [number, number][] = [[2739, 4533], [2740, 4531], [2738, 4529], [2737, 4527]];
/** Whether he can run from z `a` to `b` before a cart at `at` that was at `was` a tick ago gets there. */
export const clear = (a: number, b: number, at: number, was: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b), gap = at < lo ? lo - at : at > hi ? at - hi : 0, coming = at < lo ? at >= was : at <= was;
    return gap > (coming ? 6 : 0);
};

export type Step = 'start' | 'mine' | 'crystals';
export function readJournal(text: string): Step | 'done' {
    text = text.replace(/\s+/g, ' ');
    if (/QUEST COMPLETE/i.test(text)) return 'done';
    if (/I can start this quest/i.test(text)) return 'start';
    if (/where to use this key|used this key to reach/i.test(text)) return 'crystals';
    if (/other than the sealed main entrance|must reach the lower levels|found a lift|continue my search|too dark to navigate/i.test(text)) return 'mine';
    throw new Error(`the journal says something new: ${text.slice(-400)}`);
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), mory = morytania(bot, sdk), { me, held, slot, h } = q;
    const SEERS = { x: 2726, z: 3491 }, TEMPLE = { x: 3405, z: 3507 };
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d), square = () => `${me().worldX >> 6}_${me().worldZ >> 6}`;
    const top = () => square() === '53_150', south = () => me().worldZ < 3458 && me().worldZ > 3200 && me().worldX > 3392;
    const wet = () => square() === '42_69', bossRoom = () => square() === '43_69' && me().worldX >= 2774 && me().worldZ > 4438;
    async function ladder(l: keyof typeof LADDER) {
        const [id, x, z] = LADDER[l], from = square(); await q.eat(70); if (l === 'b3') await passage(PASSAGE); if (l === 'b2up') await passage([...PASSAGE].reverse());
        if (l === 'toValve') await passage(SHORT, NPC.cart2, (_, b, at, was) => b !== 4529 || at === 4528 && was > at);
        await q.go({ x, z }, `ladder ${l}`, 1);
        await q.use(id, `ladder ${l}`, () => square() !== from);
    }
    /** Through the tunnel with the cart, one alcove at a time. */
    async function passage(way: [number, number][], id: number = NPC.cart, safe = clear) {
        await q.go({ x: way[0]![0], z: way[0]![1] }, 'the cart tunnel', 0);
        const cart = () => sdk.getNearbyNpcs().find(n => n.id === id)?.z;
        for (const [x, z] of way.slice(1)) {
            const there = () => me().worldX === x && me().worldZ === z;
            for (let n = 0, was = cart(); n < 200 && !there(); n++) {
                await q.eat(60); await sdk.waitForTicks(1);
                const at = cart();
                if (at === undefined || was !== undefined && safe(me().worldZ, z, at, was)) { await sdk.sendWalk(x, z, true); await sdk.waitForCondition(there, 4_000).catch(() => {}); was = cart(); } else was = at;
            }
            if (!there()) throw new Error(`stuck in the cart tunnel at ${h.pos()}`);
        }
        console.log(`past the cart, hp ${me().hp}`);
    }
    async function kit() {
        if (held(ID.chisel) && held(SHARK) && held(ID.law)) return;
        const bank = held(ID.law) || q.near(SEERS, 60) ? SEERS : { x: 3185, z: 3436 };   // after a death he wakes up in Lumbridge without runes
        if (bank === SEERS && !q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(bank, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(bank, [[ID.law, 6], [ID.air, 40], [ID.fire, 5], [ID.chisel, 1], [SHARK, 18]], [ID.liftKey, ID.key]);
    }
    async function toZealot() {
        if (!south()) {
            if (!mory.below() && !mory.there()) { await kit(); if (!q.near(TEMPLE, 120)) await q.tele('varrock'); }
            await mory.cross(true); await go('swampGate'); await q.use(LOC.swampGate, 'the swamp gate', south, [/yes|enter/i]);
        }
        await go('zealot', 3);
    }
    async function liftKey() {
        if (held(ID.liftKey)) return;
        await toZealot(); let asked = 0;
        const menu = [/follow the path of Saradomin/i, /seeking challenges and quests/i, /what quest is that/i, { test: (o: string) => /any other way into the mines/i.test(o) && asked++ < 1 } as RegExp, /must be going now/i, /where is the second entrance/i, /you're nuts, goodbye/i, /found the second entrance/i, /didn't want that key/i];
        await q.talk(NPC.zealot, 'the zealot', menu);
        for (let i = 0; i < 6 && !held(ID.liftKey); i++) { const z = sdk.getNearbyNpcs().find(n => n.id === NPC.zealot); if (z) await sdk.sendInteractNpc(z.index, 3); await sdk.waitForCondition(() => held(ID.liftKey), 5_000).catch(() => {}); }
        if (!held(ID.liftKey)) throw new Error(`the zealot keeps the key: ${q.last()}`);
    }
    /** One ride of the cart, watched from the panel. */
    async function ride(): Promise<Ride> {
        await go('panel'); await q.use(LOC.panel, 'the panel', () => !!sdk.getState()!.interface?.isOpen || sdk.getState()!.modalOpen);
        const t = sdk.getState()!.tick, said = (re: RegExp) => sdk.getState()!.gameMessages.some(m => m.tick >= t && re.test(m.text));
        await sdk.sendClickComponent(START_CART);
        await sdk.waitForCondition(s => said(/seems to have sunk|come right back/i) || s.tick > t + 30, 40_000).catch(() => {});
        const how: Ride = said(/sunk/i) ? 'sunk' : said(/come right back/i) ? 'back' : 'through';
        await sdk.waitForTicks(2); if (sdk.getState()!.dialog.isOpen) await h.chat(); await sdk.sendCloseModal(); await sdk.waitForTicks(1);
        return how;
    }
    async function pull(l: keyof Points) {
        await go(l === 'j' ? 'levers2' : 'levers', 1); const t = sdk.getState()!.tick, pulled = () => sdk.getState()!.gameMessages.some(m => m.tick >= t && /pull the lever/i.test(m.text));
        await q.use(LEVERS[l], `lever ${l}`, pulled); await sdk.waitForTicks(2);
    }
    /** Empty rides until one gets through; the switches stay as they are for the real one. */
    async function setPoints() {
        let found = false, pulls = 0;
        for (let i = 0; i < 16; i++) {
            const how = await ride(); console.log(`ride ${i + 1}: ${how}`);
            if (how === 'through') return;
            if (how === 'back' && !found) { found = true; pulls = 0; }
            await pull(nextLever(found, pulls++));
        }
        throw new Error('the switches never let the cart through');
    }
    async function pick() {
        for (let i = 0; i < 8 && !held(ID.fungus); i++) {
            await go('fungus'); const l = (await sdk.scanNearbyLocs(5)).filter(l => LOC.fungus.includes(l.id)).sort((a, b) => a.distance - b.distance)[0];
            if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForCondition(() => held(ID.fungus), 5_000).catch(() => {});
        }
        if (!held(ID.fungus)) throw new Error(`no glowing fungus: ${q.last()}`);
    }
    /** Up out of the mine crumbles the fungus, so it rides the cart to the other half. */
    async function fungus() {
        if (!top()) { await toZealot(); await go('cart'); await q.use(LOC.cart, 'the old cart', () => me().worldX < 3445); await go('side'); await q.use(LOC.side, 'the side tunnel', top); }
        await go('backOut'); await q.use(LOC.backOut, 'the back way out', () => !top()); await go('rear'); await q.use(LOC.rear, 'the rear tunnel', top);
        for (const l of ['b1', 'b2', 'b3'] as const) await ladder(l);
        await setPoints(); await pick(); await go('cartIn'); await q.use(LOC.puzzleCart, 'the cart', () => !held(ID.fungus), [], ID.fungus);
        if (await ride() !== 'through') throw new Error('the loaded cart got lost');
        for (const l of ['b3up', 'b2up', 'b1up'] as const) await ladder(l);
        await go('rearOut'); await q.use(LOC.rearOut, 'the rear way out', () => !top()); await go('back'); await q.use(LOC.back, 'the back tunnel', top);
        for (const l of ['a1', 'a2', 'toCart'] as const) await ladder(l);
        await go('cartOut'); await q.use(LOC.puzzleCart, 'the cart', () => held(ID.fungus), [/take it/i]);
        await ladder('fromCart'); await ladder('toValve');
    }
    async function down() {
        if (wet() || bossRoom()) return;
        if (!held(ID.fungus)) { await liftKey(); await fungus(); }
        if (square() === '42_70') await ladder('toValve');
        for (let i = 0; i < 5 && !wet(); i++) {   // a ghost likes to close the valve again
            await q.eat(); await go('valve'); const v = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.valve); if (!v) throw new Error('no valve');
            if (held(ID.liftKey)) await sdk.sendUseItemOnLoc(slot(ID.liftKey)!.slot, v.x, v.z, v.id); await sdk.waitForTicks(4);
            await go('lift'); const l = (await sdk.scanNearbyLocs(5)).filter(l => LOC.lift.includes(l.id)).sort((a, b) => a.distance - b.distance)[0];
            if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForCondition(s => wet() || s.dialog.isOpen, 10_000).catch(() => {}); await h.chat();
        }
        if (!wet()) throw new Error(`the lift won't go: ${q.last()}`);
        await sdk.waitForTicks(8);
    }
    const ghost = () => sdk.getNearbyNpcs().some(n => (n.id === NPC.ghost || n.id === NPC.faded) && n.hp !== 0);
    const nearKey = async () => { if (!q.near({ x: WALKS.key[3], z: WALKS.key[4] }, 2)) await go('key'); const k = sdk.getNearbyNpcs().find(n => n.id === NPC.key); if (k) await sdk.sendInteractNpc(k.index, 1); };
    async function takeKey() {
        if (held(ID.key)) return;
        await down();
        if (wet()) { await go('dark'); await q.use(LOC.dark, 'the dark stairs', () => !wet()); }
        if (!bossRoom()) throw new Error(`not in the ghost's room but at ${h.pos()}`);
        if (!ghost()) { await nearKey(); await sdk.waitForCondition(s => held(ID.key) || s.dialog.isOpen, 10_000).catch(() => {}); await h.chat(); await sdk.waitForCondition(() => ghost(), 20_000).catch(() => {}); }
        // It vanishes and turns up at one of six places, some of them out of sight, so without it he goes back to the middle to look.
        for (let unseen = 0, i = 0; i < 600 && unseen < 8; i++) {
            if (!held(SHARK) && me().hp < 50) { await q.tele('varrock'); throw new Error('out of food against the ghost, teleported out'); }
            await q.eat(60);
            if (sdk.getState()!.dialog.isOpen && /falls silent/i.test(await h.chat())) break;
            const g = sdk.getNearbyNpcs().find(n => n.id === NPC.ghost && n.hp !== 0);
            if (ghost()) unseen = 0; else if (q.near({ x: WALKS.key[3], z: WALKS.key[4] }, 2)) unseen++; else await go('key');
            if (g) await sdk.sendInteractNpc(g.index, 2);
            await sdk.waitForTicks(2);
        }
        console.log(`the ghost is gone, hp ${me().hp}, ${sdk.getInventory().filter(i => i.id === SHARK).length} sharks`);
        for (let i = 0; i < 6 && !held(ID.key); i++) { await nearKey(); await sdk.waitForCondition(() => held(ID.key), 6_000).catch(() => {}); await h.chat(); }
        if (!held(ID.key)) throw new Error(`no key: ${q.last()}`);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: liftKey,
        mine: takeKey,
        crystals: async () => {
            await takeKey();
            if (bossRoom()) { await go('lightB'); await q.use(LOC.light, 'the stairs up', wet); }
            if (wet()) { await go('darkWest'); await q.use(LOC.dark, 'the western stairs', () => !wet()); }
            if (me().worldZ > 4450) {
                await go('doors'); for (let i = 0; i < 6 && me().worldZ >= 4450; i++) {
                    const d = (await sdk.scanNearbyLocs(5)).find(l => LOC.doors.includes(l.id)); if (d) await sdk.sendInteractLoc(d.x, d.z, d.id, 1); await sdk.waitForCondition(() => me().worldZ < 4450, 5_000).catch(() => {});
                }
            }
            await go('crystal'); const c = (await sdk.scanNearbyLocs(5)).filter(l => LOC.crystals.includes(l.id)).sort((a, b) => a.distance - b.distance)[0]; if (!c) throw new Error('no crystals');
            await q.use(c.id, 'the crystals', () => held(ID.shard));
        },
    });
}, { timeout: 120 * 60_000 });
