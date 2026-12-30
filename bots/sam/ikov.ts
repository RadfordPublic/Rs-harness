import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Temple of Ikov, start to finish, on the guardians' side. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/ikov.ts
// Needs a yew or magic bow (861, 859, 857 or 855) and a lit candle in the bank. He gathers the 20 limpwurt roots himself, from hobgoblins.
const JOURNAL = 7378, ROOTS = 20, ARROWS = 40, FOOD = 15;
const ITEM = { candle: 33, arrow: 78, lever: 83, lucien: 86, armadyl: 87, boots: 88, root: 225, shark: 385, fire: 554, water: 555, air: 556, law: 563 };
const KNIFE = 946, WEB = 733, BOWS = [861, 857, 859, 855], FIGHT = [1163, 1305, 1127, 1079];
const NPC = { hobgoblins: [122, 123], lucien: 273, exile: 272, guardian: 274, winelda: 276, warrior: 277 };
const LOC = { bracket: 86, lever: 87, southGate: 90, trapLever: 91, trapDoor: 92, fireDoor: 93, fearGate: 95, stairsUp: 96, stairsDown: 98, house: 102, shut: 103, open: 104, wall: 1586, ladder: 1754 };
const AT = {
    seers: { x: 2726, z: 3491 }, varrock: { x: 3185, z: 3436 }, hobgoblins: { x: 2908, z: 3286 }, lucien: { x: 2574, z: 3321 }, ladder: { x: 2677, z: 3404 }, foot: { x: 2670, z: 9806 }, darkStairs: { x: 2654, z: 9809 }, boots: { x: 2654, z: 9766 }, web: { x: 2654, z: 9765 }, stairsUp: { x: 2641, z: 9764 },
    bridge: { x: 2651, z: 9828 }, overBridge: { x: 2647, z: 9828 }, lever: { x: 2637, z: 9820 }, southGate: { x: 2661, z: 9804 }, fearGate: { x: 2661, z: 9814 }, trapLever: { x: 2664, z: 9855 }, trapDoor: { x: 2648, z: 9856 }, fireDoor: { x: 2646, z: 9869 },
    winelda: { x: 2655, z: 9875 }, wall: { x: 2643, z: 9892 }, guardian: { x: 2639, z: 9899 }, house: { x: 3176, z: 3482 },
};
const CHESTS = [[2710, 9849], [2719, 9839], [2729, 9849], [2746, 9848], [2739, 9835], [2745, 9822]].map(([x, z]) => ({ x: x!, z: z! }));

export type Step = 'start' | 'trap' | 'warrior' | 'winelda' | 'guardian' | 'exile';
/** The last thing written down decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/agreed to help the/i, 'exile'], [/Winelda teleported me across/i, 'guardian'], [/blocked by lava|attacked by a Fire Warrior/i, 'winelda'], [/arrows made of ice/i, 'warrior'], [/asked me to retrieve/i, 'trap'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, slot, go, use, talk, tele } = q;
    const worn = (id: number) => sdk.getEquipment().some(e => e.id === id), count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const under = () => me().worldZ > 9700, lit = () => me().worldZ < 9780, arrows = () => count(ITEM.arrow) + (sdk.getEquipment().find(e => e.id === ITEM.arrow)?.count ?? 0);
    const booted = () => sdk.getEquipment().some(e => /boots of lightness/i.test(e.name)), seen = (id: number) => sdk.getNearbyNpcs().find(n => n.id === id && n.hp !== 0);
    async function wear(id: number) { if (!worn(id) && held(id)) await bot.equipItem(slot(id)!); await sdk.waitForTicks(1); if (!worn(id)) throw new Error(`could not put on ${id}`); }

    /** Roots out of the bank and off hobgoblins until there are twenty, then packed light: the bridge only bears someone who weighs less than nothing. */
    async function kit(food = false) {
        if (!near(AT.seers, 60)) await tele('camelot');
        await go(AT.seers, 'the bank', 3); await q.strip();
        const banked = sdk.getBankItems().find(i => i.id === ITEM.root)?.count ?? 0, spare = sdk.getBankItems().find(i => i.id === ITEM.arrow)?.count ?? 0, bow = BOWS.find(id => sdk.getBankItems().some(i => i.id === id));
        if (!bow) throw new Error('no yew or magic bow in the bank'); await bot.closeBank();
        if (!food && banked < ROOTS) {
            await q.dress(FIGHT); await q.pack(AT.seers, [[ITEM.law, 3], [ITEM.air, 13], [ITEM.water, 1], [ITEM.shark, 3], ...(banked ? [[ITEM.root, banked] as [number, number]] : [])]);
            await tele('falador'); await go(AT.hobgoblins, 'the hobgoblins', 4);
            for (let i = 0; i < 6000 && count(ITEM.root) < ROOTS; i++) {
                await q.eat();
                const root = sdk.getGroundItems().filter(g => g.id === ITEM.root).sort((a, b) => a.distance - b.distance)[0];
                const goblin = sdk.getNearbyNpcs().filter(n => NPC.hobgoblins.includes(n.id) && n.hp !== 0 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
                if (root) await bot.pickupItem(root);
                else if (goblin && !me().combat?.inCombat) await bot.attack(goblin);
                else if (!goblin) await go(AT.hobgoblins, 'the hobgoblins', 4);
                await sdk.waitForTicks(2);
                if (i % 60 === 59) console.log(`roots ${count(ITEM.root)}/${ROOTS}, hp ${me().hp}`);
            }
            if (count(ITEM.root) < ROOTS) throw new Error(`only ${count(ITEM.root)} roots`);
            await tele('camelot'); await go(AT.seers, 'the bank', 3); await q.strip(); await bot.closeBank();
        }
        await q.pack(AT.seers, [[bow, 1], [ITEM.candle, 1], [ITEM.law, 2], [ITEM.air, 8], [ITEM.fire, 1], ...(spare ? [[ITEM.arrow, spare] as [number, number]] : []), food ? [ITEM.shark, FOOD] : [ITEM.root, ROOTS]], [ITEM.lucien, ITEM.boots, KNIFE, ITEM.shark]);   // 25 slots, so what matters most comes first
        await wear(bow); if (held(ITEM.lucien)) await wear(ITEM.lucien); if (held(ITEM.boots)) { await bot.equipItem(slot(ITEM.boots)!); await sdk.waitForTicks(1); }
    }
    const ready = () => BOWS.some(worn) && worn(ITEM.lucien) && count(ITEM.root) >= ROOTS;
    async function pendant() { await go(AT.lucien, 'Lucien', 3); await talk(NPC.lucien, 'Lucien', [/a mighty hero/i, /sounds like a laugh/i]); await q.listen(() => false, [/sounds like a laugh/i]); await wear(ITEM.lucien); }
    /** For the Fire Warrior: food in place of the roots. The south gate stays open once its lever is pulled, so no bridge and no weight to mind. */
    async function armed() {
        if (under() && count(ITEM.shark) >= FOOD / 2) return;
        await kit(true); if (!worn(ITEM.lucien)) await pendant();
        await go(AT.ladder, 'the ladder', 2); await use(LOC.ladder, 'the ladder', under);
    }
    async function shoot() {
        const w = () => seen(NPC.warrior);
        for (let i = 0; i < 250 && w(); i++) {
            if (me().hp < 45 && !held(ITEM.shark)) { await tele('camelot'); throw new Error('ran out of food on the Fire Warrior'); }
            await q.eat(60);
            const down = sdk.getGroundItems().filter(g => g.id === ITEM.arrow && g.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (!worn(ITEM.arrow) && down) await bot.pickupItem(down);
            if (!worn(ITEM.arrow) && held(ITEM.arrow)) { await bot.equipItem(slot(ITEM.arrow)!); await sdk.waitForTicks(1); }
            if (!worn(ITEM.arrow) && !down) throw new Error('out of ice arrows');
            const n = w(); if (n && worn(ITEM.arrow)) await sdk.sendInteractNpc(n.index, 2);   // again each time: eating stops the shooting
            await sdk.waitForTicks(6);
            if (i % 10 === 9) console.log(`the Fire Warrior ${w()?.hp ?? '?'}/${w()?.maxHp ?? '?'}, arrows ${arrows()}, hp ${me().hp}`);
        }
        if (w()) throw new Error(`could not beat the Fire Warrior: ${q.last()}`);
        console.log(`beat the Fire Warrior, hp ${me().hp}`);
    }
    async function temple() {
        const bootless = !booted() && !held(KNIFE) || booted() && me().runWeight >= 0;   // or too heavy for the bridge
        if (under() && !bootless && count(ITEM.root) >= ROOTS) return;
        if (bootless || !worn(ITEM.lucien) && !held(ITEM.lucien) || !BOWS.some(worn) || count(ITEM.root) < ROOTS) await kit();
        if (!worn(ITEM.lucien)) await pendant();
        await go(AT.ladder, 'the ladder', 2); await use(LOC.ladder, 'the ladder', under);
    }
    async function boots() {
        if (booted() && !lit()) return;
        if (!lit()) { await go(AT.darkStairs, 'the dark stairs', 1); await use(LOC.stairsDown, 'the dark stairs', lit); }
        if (!booted()) {
            // They lie in a closet, and the web is its door. A slash doesn't always cut it.
            await go(AT.web, 'the web', 0);
            for (let i = 0; i < 20; i++) { const w = (await sdk.scanNearbyLocs(4)).find(l => l.id === WEB); if (!w) break; await sdk.sendUseItemOnLoc(slot(KNIFE)!.slot, w.x, w.z, w.id); await sdk.waitForTicks(4); }
            await q.pickUp(ITEM.boots, AT.boots, 'the boots', 1); await bot.equipItem(slot(ITEM.boots)!); await sdk.waitForTicks(2);
            await sdk.sendWalk(AT.web.x, AT.web.z - 1); await sdk.waitForTicks(4);   // out before the web grows back
            if (!booted()) throw new Error('the boots are not on');
        }
        await go(AT.stairsUp, 'the stairs up', 1); await use(LOC.stairsUp, 'the stairs up', () => !lit());
        if (held(KNIFE)) { await sdk.sendDropItem(slot(KNIFE)!.slot); await sdk.waitForTicks(1); }
    }
    async function bridge(over: boolean) {
        const from = over ? AT.bridge : AT.overBridge, to = over ? AT.overBridge : AT.bridge, across = () => over ? me().worldX <= 2647 : me().worldX >= 2651;
        await go(from, 'the bridge', 0); if (me().runWeight >= 0) throw new Error(`too heavy for the bridge: ${me().runWeight}`);
        for (let i = 0; i < 6 && !across(); i++) { await q.eat(); await sdk.sendWalk(to.x, to.z); await sdk.waitForCondition(across, 7_000).catch(() => {}); }
        if (!across()) throw new Error(`stuck at the bridge: ${h.pos()} ${q.last()}`);
        await sdk.waitForTicks(2);
    }
    /** Through the south gate, which wants a lever from over the bridge first, to the chests with the ice arrows. */
    async function iceArrows() {
        if (arrows() >= ARROWS) return;
        if (lit()) await boots();   // a run that broke off down there
        const south = () => me().worldZ <= 9802;
        const gate = async () => { await go(AT.southGate, 'the south gate', 1); const g = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.southGate); if (g) await sdk.sendInteractLoc(g.x, g.z, g.id, 1); await q.listen(south); return south(); };
        if (!(await gate())) {
            if (!held(ITEM.lever)) { await boots(); await bridge(true); await q.pickUp(ITEM.lever, AT.lever, 'the lever', 1); await bridge(false); }
            await go(AT.foot, 'the lever bracket', 1); await use(LOC.bracket, 'the bracket', () => !held(ITEM.lever), [], ITEM.lever);
            const l = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.lever); if (!l) throw new Error('no lever in the bracket');
            await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await q.listen(() => false);
            if (!(await gate())) throw new Error(`the south gate stays shut: ${q.last()}`);
        }
        for (let i = 0; i < 90 && arrows() < ARROWS; i++) {
            const c = CHESTS[i % CHESTS.length]!, chest = async (id: number) => (await sdk.scanNearbyLocs(3)).find(l => l.id === id);
            await q.eat(); await go(c, 'a chest', 1);
            const shut = await chest(LOC.shut); if (shut) { await sdk.sendInteractLoc(shut.x, shut.z, shut.id, 1); await sdk.waitForTicks(3); }
            const open = await chest(LOC.open), had = arrows();
            if (open) { await sdk.sendInteractLoc(open.x, open.z, open.id, 1); await sdk.waitForTicks(3); await h.chat(); }
            if (arrows() > had) console.log(`ice arrows: ${arrows()}`);
        }
        if (arrows() < ARROWS) throw new Error(`only ${arrows()} ice arrows`);
        await go({ x: 2661, z: 9802 }, 'the south gate', 1); await use(LOC.southGate, 'the south gate', () => me().worldZ >= 9803);
    }
    async function trapLever(op: 1 | 2) {
        if (me().worldZ < 9815) { await go(AT.fearGate, 'the gate of fear', 1); await use(LOC.fearGate, 'the gate of fear', () => me().worldZ >= 9815); }
        await go(AT.trapLever, 'the trapped lever', 1);
        const l = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.trapLever); if (!l) throw new Error('no trapped lever');
        await sdk.sendInteractLoc(l.x, l.z, l.id, op); await q.listen(() => false);
    }
    async function toFireDoor() {
        if (me().worldZ < 9815) { await go(AT.fearGate, 'the gate of fear', 1); await use(LOC.fearGate, 'the gate of fear', () => me().worldZ >= 9815); }
        if (me().worldZ < 9858) { await go(AT.trapDoor, "the lever's door", 1); await use(LOC.trapDoor, "the lever's door", () => me().worldZ >= 9858); }
        await go(AT.fireDoor, 'the last door', 1);
    }
    const over = () => under() && (me().worldZ >= 9881 || (me().worldZ > 9870 && me().worldX >= 2660));
    async function winelda() {
        if (over()) return;   // she has had the roots
        await temple();
        if (me().worldZ < 9871) { await toFireDoor(); await use(LOC.fireDoor, 'the last door', () => me().worldZ >= 9871); }
        await go(AT.winelda, 'Winelda', 2); await talk(NPC.winelda, 'Winelda', [/^yes i do/i]); await q.listen(over, [/^yes i do/i]);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await kit(); await pendant(); },
        trap: async () => { await temple(); await iceArrows(); await trapLever(2); },
        warrior: async () => {
            await armed(); await iceArrows(); await trapLever(1); await toFireDoor();
            if (held(ITEM.arrow)) { await bot.equipItem(slot(ITEM.arrow)!); await sdk.waitForTicks(1); }
            if (!worn(ITEM.arrow)) throw new Error('the ice arrows are not on');
            await use(LOC.fireDoor, 'the last door', () => !!seen(NPC.warrior)); await sdk.waitForTicks(8);
            await shoot(); await sdk.waitForTicks(3);
        },
        winelda,
        guardian: async () => {
            await winelda(); if (!over()) throw new Error(`not over the lava: ${h.pos()}`);
            const p = sdk.getEquipment().find(e => e.id === ITEM.lucien); if (p) await bot.unequipItem(p);   // they kill whoever wears it
            if (me().worldZ < 9893) { await go(AT.wall, 'the secret wall', 1); await use(LOC.wall, 'the secret wall', () => me().worldZ >= 9893); }
            const a = [/seek the staff/i, /grand reward/i, /yearly bath/i, /ok! i'll help/i];
            await go(AT.guardian, 'the guardians', 3); await talk(NPC.guardian, 'the guardian', a); await q.listen(() => held(ITEM.armadyl), a);
        },
        exile: async () => {
            if (!worn(ITEM.armadyl) && !held(ITEM.armadyl)) throw new Error('the pendant of Armadyl is gone: ask a guardian for another');
            if (me().worldZ > 3600 || !near(AT.house, 100)) await tele('varrock');
            if (!held(ITEM.shark) || !worn(FIGHT[1]!)) {
                await go(AT.varrock, 'the bank', 3); await q.dress(FIGHT); await q.pack(AT.varrock, [[ITEM.shark, 15]], [ITEM.armadyl]);
                while (me().hp < 85 && held(ITEM.shark)) await bot.eatFood(slot(ITEM.shark)!);
            }
            await wear(ITEM.armadyl);
            await go(AT.house, "Lucien's house", 2); if (me().worldZ > 3480) await use(LOC.house, 'his door', () => me().worldZ <= 3480);
            await q.fight(NPC.exile, 'Lucien', () => sdk.getState()!.dialog.isOpen || !seen(NPC.exile)); await q.listen(() => false);
        },
    });
}, { timeout: 180 * 60_000 });

if (import.meta.main) await main();
