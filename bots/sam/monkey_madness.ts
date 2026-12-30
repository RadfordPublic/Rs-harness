import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { play } from '../shared/puzzle';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';

// Monkey Madness, start to finish. Each step comes from the journal and from what he owns, so it can be stopped and run again.
// The hangar's control panel needs shared/puzzle_client.ts as the game client. Until he has the greegree the way into the monkeys' village is getting himself jailed.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/monkey_madness.ts
const JOURNAL = 11132, PANEL_BOARD = 11130;   // PANEL_BOARD: see shared/puzzle_client.ts, which only a game client can import
export const ITEM = {
    seal: 4004, orders: 4005, dentures: 4006, bar: 4007, mould: 4020, amulet: 4021, unstrung: 4022, talisman: 4023, greegree: 4031, monkey: 4033, sigil: 4035, bones: 3183,
    gold: 2357, wool: 1759, banana: 1963, shark: 385, prayer: 139, coins: 995, law: 563, air: 556,
};
const SPECIAL = [ITEM.seal, ITEM.orders, ITEM.dentures, ITEM.bar, ITEM.mould, ITEM.amulet, ITEM.unstrung, ITEM.talisman, ITEM.greegree, ITEM.sigil, ITEM.bones];
const NPC = { pilot: 170, king: 670, daero: 1407, waydar: 1408, garkor: 1411, lumdo: 1419, zooknock: 1425, caranock: 1427, trefaji: 1431, aberab: 1432, kruk: 1441, child: 1452, aunt: 1454, elder: 1462, zooMonkey: 1463, minder: 1469, demon: 1472 };
const LOC = {
    strongholdGate: 190, treeDoor: 1967, treeLadder: [1747, 1748, 2884, 1746], yardGate: 2438, panel: 4871, dungeon: 4780, jail: 4799, village: 4787, warehouse: 4710, dentures: 4715, hole: 4714, mould: 4724,
    trapdoor: 4879, trapdoorOpen: 4880, fire: 4765, towerWest: 4775, towerEast: 4776, throne: 4771,
};
export const AT = {
    seers: { x: 2726, z: 3491 }, strongholdGate: { x: 2461, z: 3381 }, treeDoor: { x: 2465, z: 3491 }, treeLadder: { x: 2466, z: 3496 }, king: { x: 2466, z: 3497 }, daero: { x: 2484, z: 3486 }, pilot: { x: 2465, z: 3500 },
    yardGate: { x: 2943, z: 3041 }, caranock: { x: 2955, z: 3025 }, monkeys: { x: 2755, z: 3172 }, zoo: { x: 2602, z: 3272 },
    landing: { x: 2801, z: 2707 }, dungeon: { x: 2763, z: 2704 }, zooknock: { x: 2803, z: 9144 }, gate: { x: 2720, z: 2764 }, ravine: { x: 2721, z: 2758 }, garkor: { x: 2805, z: 2761 }, warehouse: { x: 2764, z: 2763 }, corner: { x: 2768, z: 2766 }, dentures: { x: 2768, z: 2769 },
    mould: { x: 2782, z: 9173 }, trapdoor: { x: 2806, z: 2785 }, fire: { x: 2811, z: 9206 }, child: { x: 2743, z: 2794 }, towerWest: { x: 2713, z: 2767 }, towerEast: { x: 2728, z: 2766 }, kruk: { x: 2726, z: 2765 }, elder: { x: 2801, z: 2755 }, throne: { x: 2802, z: 2763 },
};
/** Map squares: the hangar before and after the panel, the island of wrecked gliders, the atoll, its caves, and the battleground. */
const square = (x: number, z: number, w = 1, h = 1) => (t: Pt) => t.x >= x * 64 && t.x < (x + w) * 64 && t.z >= z * 64 && t.z < (z + h) * 64;
export const inHangar = (t: Pt) => square(37, 154)(t) || square(40, 70, 2)(t), onWrecks = square(45, 42), onAtoll = square(42, 42, 2, 2), below = square(42, 142, 2, 2), inBattle = square(42, 143);
export const inCell = (t: Pt) => t.x >= 2769 && t.x <= 2776 && t.z >= 2792 && t.z <= 2795;
/** North of the gate, or on the ground behind the throne. The landing and the ravine are not. */
export const inVillage = (t: Pt) => onAtoll(t) && (t.z > 2766 || t.x > 2745 && t.z > 2731);
/** Where the sleeping guard wakes up from footsteps. */
export const heard = (t: Pt) => t.x >= 2762 && t.x <= 2767 && t.z >= 2767 && t.z <= 2772;

type Step = 'start' | 'shipyard' | 'report' | 'orders' | 'panel' | 'fly' | 'garkor' | 'warehouse' | 'bones' | 'bar' | 'amulet' | 'string' | 'talisman' | 'greegree' | 'audience' | 'zoo' | 'sigil' | 'battle' | 'king';
/** `owns`: what he carries or has banked. It decides the second chapter, where the journal only lists what is missing. */
export function nextStep(text: string, owns: (id: number) => boolean): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/must now report to King Narnode|slay Glough's/i.test(text)) return 'king';
    if (/given me a sigil/i.test(text)) return 'battle';
    if (/Chapter 3/.test(text)) return /earnt Awowogei's favour/i.test(text) ? 'sigil' : /rescue one of the Karamjan type/i.test(text) ? 'zoo' : 'audience';
    if (/Chapter 2/.test(text)) {
        if (!/Zooknock, about obtaining|have seen Zooknock about/i.test(text)) return 'garkor';
        if (owns(ITEM.talisman) && (owns(ITEM.amulet) || owns(ITEM.unstrung))) return 'greegree';
        if (owns(ITEM.amulet)) return 'talisman';
        if (owns(ITEM.unstrung)) return 'string';
        if (owns(ITEM.bar)) return 'amulet';
        return !owns(ITEM.dentures) || !owns(ITEM.mould) ? 'warehouse' : !owns(ITEM.bones) ? 'bones' : 'bar';
    }
    if (/have completed reinitialisation|landed our glider/i.test(text)) return 'fly';
    if (/Underground Military Glider Hangar/i.test(text)) return 'panel';
    if (/must take the orders|given Narnode's orders|taken the orders/i.test(text)) return 'orders';
    if (/should report back to King Narnode/i.test(text)) return 'report';
    if (/agreed to investigate|on a mission for King Narnode|currently on a mission/i.test(text)) return 'shipyard';
    if (/start this quest|asked if I would find out/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 500)}`);
}
/** Daero's three subjects, each asked about once, then leave. */
export function subjects(): RegExp[] {
    const left = new Set(['journey', '10th squad', 'caranock']);
    const ask = /^talk about/i;
    ask.test = s => { const k = [...left].find(k => new RegExp(`^talk about (the )?${k}`, 'i').test(s)); return !!k && left.delete(k); };
    return [ask, /return to previous/i, /^leave/i, /who is it/i];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, talk, listen, tele } = q;
    const here = (): Pt => ({ x: me().worldX, z: me().worldZ }), npc = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
    const YES = [/^yes\b/i], worn = (id: number) => sdk.getEquipment().some(e => e.id === id);
    const moved = (ok: (t: Pt) => boolean, ms = 60_000) => sdk.waitForCondition(() => ok(here()), ms).then(() => true, () => false);
    const wear = async (id: number, op = 2) => { for (let i = 0; i < 4 && !worn(id); i++) { await sdk.sendUseItem(slot(id)!.slot, op); await sdk.waitForCondition(() => worn(id), 4_000).catch(() => {}); } if (!worn(id)) throw new Error(`could not put on item ${id}: ${q.last()}`); };
    const unhold = async () => { const e = sdk.getEquipment().find(e => e.id === ITEM.greegree); if (e) await bot.unequipItem(e); };
    const prayer = async (name: 'protect_from_melee' | 'protect_from_magic' | 'protect_from_missiles') => {
        const drink = sdk.getInventory().find(i => /^prayer potion/i.test(i.name));
        if (drink && sdk.getSkill('Prayer')!.level < 15) { await sdk.sendUseItem(drink.slot); await sdk.waitForTicks(3); }
        if (sdk.getSkill('Prayer')!.level > 0 && !sdk.isPrayerActive(name)) await sdk.sendTogglePrayer(name);
    };

    // ---- Getting there and away ----
    async function home() {
        await unhold(); await bot.deactivateAllPrayers();
        if (!q.near(AT.seers, 60)) await tele('camelot');
    }
    /** Everything the quest gave him comes along: it would be a long way back for one thing. */
    async function pack(items: [number, number][] = [], sharks = 14) {
        await home(); await q.pack(AT.seers, [[ITEM.coins, 200], [ITEM.law, 2], [ITEM.air, 10], ...items], [...SPECIAL.filter(id => !items.some(([i]) => i === id)), ITEM.prayer, [ITEM.shark, sharks]]);
        await q.dress(); await q.pray();
        if (held(ITEM.amulet)) await wear(ITEM.amulet);
    }
    const inTree = () => me().worldX >= 2437 && me().worldX <= 2495 && (me().level > 0 || Math.hypot(me().worldX - 2465.5, me().worldZ - 3495.5) < 5);
    async function tree(floor: number) {
        if (!inTree()) {
            if (me().worldZ < 3382 || me().worldX > 2500) { await go(AT.strongholdGate, 'the stronghold gate', 1); await use(LOC.strongholdGate, 'the stronghold gate', () => me().worldZ > 3382, [/OK then/i]); }
            await go(AT.treeDoor, 'the tree door', 1); await use(LOC.treeDoor, 'the tree door', inTree);
        }
        while (me().level !== floor) {
            const from = me().level;
            await go(AT.treeLadder, 'the ladder', 1);
            await use(LOC.treeLadder[from]!, 'the ladder', () => me().level !== from, [], undefined, from === 1 || from === 2 ? (floor > from ? 2 : 3) : 1);
        }
    }
    async function king(answers: RegExp[] = []) { await tree(0); await go(AT.king, 'King Narnode'); await talk(NPC.king, 'King Narnode', answers); await listen(() => false, answers); }
    async function hangar() {
        if (inHangar(here())) return;
        await tree(1); await go(AT.daero, 'Daero', 3);
        const answers = [...subjects(), ...YES];
        await talk(NPC.daero, 'Daero', answers); await listen(() => inHangar(here()), answers);
        if (!await moved(inHangar, 15_000)) throw new Error(`Daero did not take him along: ${q.last()}`);
        await sdk.waitForTicks(6);
    }
    /** Blindfold, glider, boat. */
    async function atoll() {
        if (onAtoll(here())) return;
        if (!onWrecks(here())) {
            await hangar();
            await talk(NPC.daero, 'Daero', [/how do I return here/i]).catch(() => {});   // the first time he has to give the order
            await talk(NPC.waydar, 'Waydar', YES); await listen(() => onWrecks(here()), YES);
            if (!await moved(onWrecks, 20_000)) throw new Error(`no flight: ${q.last()}`);
            await sdk.waitForTicks(5);
        }
        for (let i = 0; i < 4 && !onAtoll(here()); i++) {
            await talk(NPC.lumdo, 'Lumdo'); await listen(() => onAtoll(here()));
            if (await moved(onAtoll, 8_000)) break;
            await talk(NPC.waydar, 'Waydar', [/cannot convince Lumdo/i, /what shall we do now/i]);   // he outranks Lumdo's sergeant
            await sdk.waitForCondition(() => { if (sdk.getState()!.dialog.isOpen) void h.chat(); return onAtoll(here()); }, 120_000).catch(() => {});   // a cutscene
        }
        if (!onAtoll(here())) throw new Error(`no boat to the atoll from ${h.pos()}: ${q.last()}`);
        await h.chat(); await bot.closeInterface(); await sdk.waitForTicks(3);
    }

    // ---- In the village ----
    /** Out of the cell while both guards are away from the door. They only knock him back in. */
    async function escape() {
        await h.chat();
        const clear = () => ![NPC.trefaji, NPC.aberab].some(id => { const g = npc(id); return g && Math.max(Math.abs(g.x - 2771), Math.abs(g.z - 2796)) < 5; });
        await go({ x: 2771, z: 2794 }, 'the cell door', 1);
        await sdk.waitForCondition(clear, 60_000).catch(() => {});
        await sdk.sendInteractLoc(2771, 2795, LOC.jail, 1); await sdk.waitForCondition(() => !inCell(here()), 4_000).catch(() => {});
    }
    async function enter() {
        await atoll();
        if (inVillage(here())) return;
        if (held(ITEM.greegree)) await wear(ITEM.greegree);
        if (worn(ITEM.greegree)) {
            await go(AT.gate, 'the gate', 1); await use(LOC.village, 'the gate', () => inVillage(here()));
        } else {
            for (let i = 0; i < 60 && !inVillage(here()); i++) {   // under the ravine archers' bows until they knock him out
                await q.eat(); await prayer('protect_from_missiles');
                if (!q.near(AT.ravine, 3)) await h.walk(AT.ravine, 'the ravine', 2); else await sdk.waitForTicks(8);
            }
            if (!inVillage(here())) throw new Error('nobody will arrest him');
            await sdk.waitForTicks(3); await listen(() => false);
        }
    }
    /** Walks through the village, out of the cell again if they catch him. */
    async function sneak(t: Pt, what: string, d = 2) {
        for (let i = 0; i < 30; i++) {
            await q.eat(); if (!worn(ITEM.greegree)) await prayer('protect_from_melee');
            if (inCell(here())) { await escape(); continue; }
            if (q.near(t, d)) return;
            await h.walk(t, what, Math.max(0, d - 1));
        }
        throw new Error(`could not get to ${what} from ${h.pos()}`);
    }
    /** Hands things over and reads what he says. */
    async function give(id: number) {
        for (let i = 0; i < 4 && held(id); i++) { await sdk.sendUseItemOnNpc(slot(id)!.slot, npc(NPC.zooknock)!.index); await listen(() => false); }
        if (held(id)) throw new Error(`Zooknock won't take item ${id}: ${q.last()}`);
    }
    async function zooknock() {
        await atoll(); await go(AT.dungeon, 'the ladder', 1); await use(LOC.dungeon, 'the ladder', () => below(here()));
        for (let i = 0; i < 80 && !q.near(AT.zooknock, 4); i++) { await q.eat(); await prayer('protect_from_melee'); await h.walk(AT.zooknock, 'Zooknock', 3); }
        await go(AT.zooknock, 'Zooknock', 4); await bot.deactivateAllPrayers();
    }
    const ASK = [/be back later/i];

    await q.follow<Step>(async () => {
        const text = await q.journal(JOURNAL);
        if (/Chapter 2/.test(text) && !/Chapter 3/.test(text)) { await pack(); }   // the only way to see everything he owns
        return nextStep(text, id => held(id) || worn(id));
    }, {
        async start() { await home(); await q.dress(); await q.pack(AT.seers, [[ITEM.coins, 200], [ITEM.law, 3], [ITEM.air, 15], [ITEM.shark, 10]]); await king(YES); },
        async shipyard() {
            const karamja = () => me().worldX > 2800 && me().worldZ < 3200, inYard = () => me().worldX >= 2945 && me().worldZ < 3100;
            if (!karamja()) { await tree(3); await go(AT.pilot, 'the pilot', 2); await talk(NPC.pilot, 'the pilot', [/Take me to Karamja please/i]); await listen(karamja); }
            if (!inYard()) { await go(AT.yardGate, 'the shipyard gate', 1); await use(LOC.yardGate, 'the shipyard gate', inYard); }
            await go(AT.caranock, 'Caranock', 3); await talk(NPC.caranock, 'Caranock'); await listen(() => false);
        },
        async report() { await home(); await king(); },
        async orders() { if (!inTree() && !inHangar(here())) await home(); await hangar(); },
        async panel() {
            await hangar(); await talk(NPC.daero, 'Daero', [/how do I return here/i]); await listen(() => false);
            await go({ x: 2394, z: 9882 }, 'the control panel', 2);
            const old = square(37, 154);
            await play(sdk, PANEL_BOARD, () => sdk.sendInteractLoc(2394, 9883, LOC.panel, 1));
            await sdk.waitForCondition(() => inHangar(here()) && !old(here()) && here().x > 2624, 60_000);   // a cutscene in a copy of the hangar
            await sdk.waitForTicks(4);
        },
        async fly() { if (!inHangar(here()) && !onWrecks(here())) await pack(); await atoll(); },
        async garkor() { await enter(); await sneak(AT.garkor, 'Garkor'); await talk(NPC.garkor, 'Garkor'); await listen(() => false); await home(); },
        async warehouse() {
            await enter();
            const inside = () => here().x >= 2759 && here().x <= 2770 && here().z >= 2764 && here().z <= 2772;
            for (let i = 0; i < 12 && here().z < 9000; i++) {
                await sneak(AT.warehouse, 'the warehouse', 1);
                await sdk.sendInteractLoc(2764, 2764, LOC.warehouse, 1); await sdk.waitForCondition(inside, 6_000).catch(() => {});
                if (!inside()) continue;
                const step = async (t: Pt) => { await sdk.sendWalk(t.x, t.z); await sdk.waitForCondition(() => q.near(t, 0) || inCell(here()), 6_000).catch(() => {}); return q.near(t, 0); };
                if (!held(ITEM.dentures)) { if (!await step(AT.corner) || !await step(AT.dentures)) continue; await use(LOC.dentures, 'the crate of dentures', () => held(ITEM.dentures) || inCell(here()), YES); }
                if (inCell(here()) || !await step(AT.corner)) continue;
                await use(LOC.hole, 'the hole', () => here().z > 9000 || inCell(here()), YES);
            }
            if (here().z < 9000) throw new Error('he keeps being caught in the warehouse');
            await h.chat(); await sdk.waitForTicks(4); await go(AT.mould, 'the crate of moulds', 1); await use(LOC.mould, 'the crate of moulds', () => held(ITEM.mould), YES);
            await home();
        },
        async bones() {
            await pack(); await go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne); await go(AT.monkeys, 'the monkeys', 4);
            const lying = () => sdk.getGroundItems().find(g => g.id === ITEM.bones);
            for (let i = 0; i < 20 && !held(ITEM.bones); i++) {
                const g = lying(); if (g) { await bot.pickupItem(g); continue; }
                const m = sdk.getNearbyNpcs().filter(n => /^monkey$/i.test(n.name) && n.hp !== 0 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
                if (m && !me().combat?.inCombat) await bot.attack(m); else if (!m) await go(AT.monkeys, 'the monkeys', 2);
                await sdk.waitForCondition(() => !!lying(), 6_000).catch(() => {});
            }
            if (!held(ITEM.bones)) throw new Error('no monkey bones'); await home();
        },
        async bar() {
            await pack([[ITEM.gold, 1], [ITEM.dentures, 1], [ITEM.mould, 1], [ITEM.bones, 1]]); await zooknock();
            await talk(NPC.zooknock, 'Zooknock', [/for the monkey amulet/i, ...ASK]); await listen(() => false, ASK);
            for (const id of [ITEM.bones, ITEM.gold, ITEM.dentures]) await give(id);
            await sdk.sendUseItemOnNpc(slot(ITEM.mould)!.slot, npc(NPC.zooknock)!.index); await listen(() => held(ITEM.bar));   // he hands the mould back, so `give` would not see it go
            if (!held(ITEM.bar)) throw new Error(`no enchanted bar: ${q.last()}`);
            await h.chat(); await home();
        },
        async amulet() {
            await pack([[ITEM.bar, 1], [ITEM.mould, 1]]); await enter();
            for (let i = 0; i < 10 && here().z < 9000; i++) {
                await sneak(AT.trapdoor, 'the temple trapdoor', 2);
                await sdk.sendInteractLoc(2807, 2785, LOC.trapdoor, 1); await sdk.waitForTicks(3); await sdk.sendInteractLoc(2807, 2785, LOC.trapdoorOpen, 1);
                await sdk.waitForCondition(() => here().z > 9000, 5_000).catch(() => {});
            }
            await go(AT.fire, 'the flames', 2); await use(LOC.fire, 'the flames', () => held(ITEM.unstrung), [], ITEM.bar); await home();
        },
        async string() { await pack([[ITEM.wool, 1]]); await q.mix(ITEM.unstrung, ITEM.wool, ITEM.amulet); },
        async talisman() {
            await pack(); await enter();
            const bananas = () => sdk.getInventory().filter(i => i.id === ITEM.banana).length, aunt = () => { const a = npc(NPC.aunt); return !!a && a.x >= 2740 && a.x <= 2746 && a.z >= 2792 && a.z <= 2798; };
            for (let i = 0; i < 40 && !held(ITEM.talisman); i++) {
                await sneak(AT.child, 'the monkey child', 3);
                if (aunt()) { await sdk.waitForCondition(() => !aunt() || inCell(here()), 30_000).catch(() => {}); continue; }
                if (bananas() < 5) {   // from the trees around him
                    const t = (await sdk.scanNearbyLocs(8)).filter(l => l.id >= 4749 && l.id <= 4753).sort((a, b) => a.distance - b.distance)[0];
                    if (t) { const n = bananas(); await sdk.sendInteractLoc(t.x, t.z, t.id, 1); await sdk.waitForCondition(() => bananas() > n || inCell(here()), 5_000).catch(() => {}); continue; }
                }
                await talk(NPC.child, 'the monkey child', [/monkey's uncle/i, /how many bananas/i]).catch(() => {}); await listen(() => held(ITEM.talisman) || inCell(here()));
            }
            if (!held(ITEM.talisman)) throw new Error(`no talisman: ${q.last()}`); await home();
        },
        async greegree() {
            await pack([[ITEM.talisman, 1]]); await zooknock();
            await talk(NPC.zooknock, 'Zooknock', [/for the monkey talisman/i, ...ASK]); await listen(() => false, ASK);
            if (held(ITEM.bones)) await give(ITEM.bones);
            await give(ITEM.talisman);
            await sdk.waitForCondition(() => held(ITEM.greegree), 10_000);
            for (let i = 0; i < 40; i++) { await h.chat(); await sdk.waitForTicks(5); if (i > 6 && below(here())) break; }   // a cutscene somewhere else
            await bot.closeInterface(); await home();
        },
        async audience() {
            await pack([[ITEM.greegree, 1]]); await enter();
            await sneak(AT.garkor, 'Garkor'); await talk(NPC.garkor, 'Garkor'); await listen(() => false);
            await sneak(AT.elder, 'the elder guard', 2); await talk(NPC.elder, 'the elder guard'); await listen(() => false);
            await go(AT.towerWest, 'the western tower', 1); await use(LOC.towerWest, 'the western tower', () => me().level === 2);
            await go(AT.towerEast, 'the bridge', 1); await use(LOC.towerEast, 'the eastern tower', () => me().level === 0);
            await talk(NPC.kruk, 'Kruk'); await listen(() => q.near(AT.throne, 6)); if (!await moved(() => q.near(AT.throne, 6), 15_000)) throw new Error(`Kruk won't take him: ${q.last()}`);
            await sdk.waitForTicks(4); await use(LOC.throne, 'Awowogei', () => false).catch(() => {});   // the journal tells what came of it
            await home();
        },
        /** No teleport with the monkey in his pack: it would be gone. */
        async zoo() {
            const inPen = () => here().x >= 2598 && here().x <= 2606 && here().z >= 3275 && here().z <= 3282;
            if (!held(ITEM.monkey)) {
                if (!inPen()) {
                    await pack([[ITEM.greegree, 1]]); await go(AT.zoo, 'the zoo', 2); await wear(ITEM.greegree);
                    for (let i = 0; i < 4 && !inPen(); i++) { await talk(NPC.minder, 'the monkey minder'); await moved(inPen, 6_000); }
                    if (!inPen()) throw new Error('not in the monkey pen');
                }
                await talk(NPC.zooMonkey, 'a monkey'); await listen(() => held(ITEM.monkey));
                if (!held(ITEM.monkey)) throw new Error(`no monkey wants to come: ${q.last()}`);
            }
            for (let i = 0; i < 6 && inPen(); i++) { if (!worn(ITEM.greegree)) await wear(ITEM.greegree); await talk(NPC.minder, 'the monkey minder'); await moved(() => !inPen(), 6_000); }
            await unhold(); await enter();
            for (let i = 0; i < 4 && !(q.near(AT.throne, 4) && here().z > 2757); i++) { await sneak(AT.elder, 'the elder guard', 2); await talk(NPC.elder, 'the elder guard'); await moved(() => here().z > 2757, 6_000); }
            await use(LOC.throne, 'Awowogei', () => !held(ITEM.monkey)); await listen(() => false);
        },
        async sigil() {
            if (!onAtoll(here())) await pack([[ITEM.greegree, 1]]);
            await enter();
            for (let i = 0; i < 3 && !held(ITEM.sigil); i++) {
                await sneak(AT.garkor, 'Garkor'); await talk(NPC.garkor, 'Garkor'); await listen(() => held(ITEM.sigil));
                for (let j = 0; j < 40 && !onAtoll(here()); j++) { await h.chat(); await sdk.waitForTicks(5); }   // the first talk ends in a cutscene
                await bot.closeInterface(); await sdk.waitForTicks(3);
            }
            if (!held(ITEM.sigil)) throw new Error(`no sigil: ${q.last()}`); await h.chat(); await home();
        },
        async battle() {
            await pack([[ITEM.sigil, 1]], 20); await wear(ITEM.sigil);
            if (!await moved(inBattle, 60_000)) throw new Error(`the sigil did nothing: ${q.last()}`);
            await listen(() => !!npc(NPC.demon)); await sdk.waitForCondition(() => !!npc(NPC.demon), 30_000);
            const started = Date.now(); let seen = Date.now();
            while (Date.now() - seen < 12_000 && Date.now() - started < 15 * 60_000 && inBattle(here())) {   // over once the demon has been gone for a while
                await q.eat(65); await prayer('protect_from_magic');
                const d = npc(NPC.demon);
                if (d && d.hp !== 0) { seen = Date.now(); if (!me().combat?.inCombat) await bot.attack(d); }
                if (sdk.getState()!.dialog.isOpen) await h.chat();
                await sdk.waitForCondition(() => me().hp < 65, 2_400).catch(() => {});
            }
            await home();
        },
        async king() { await home(); await q.pack(AT.seers, [[ITEM.coins, 200], [ITEM.law, 2], [ITEM.air, 10]]); await king(); },
    });
}, { timeout: 5 * 60 * 60_000 });

if (import.meta.main) await main();
