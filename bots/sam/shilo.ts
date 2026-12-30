import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';
import { karamja } from '../shared/karamja';
import { DOCKS, sail } from '../shared/ship';

// Shilo Village, start to finish (Jungle Potion first). Each step comes from the journal and the pack, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/shilo.ts      without STEP it only says what comes next
const JOURNAL = 7376;
const ITEM = { litCandle: 33, candle: 36, shark: 385, bones: 526, air: 556, law: 563, tinderbox: 590, shard: 604, key: 605, tattered: 607, crumpled: 608, queen: 609, zadimus: 610, beads: 616, ivory: 618, pommel: 623, belt: 625, spade: 952, rope: 954, coins: 995, chisel: 1755, wire: 1794, hammer: 2347, bar: 2349 };
const NPC = { mosol: 500, trufitus: 740, undead: [502, 503, 504, 505], naz: [507, 508, 509] };
const LOC = { mound: 2217, fissure: 2218, roped: 2219, rubble: 2220, books: 2222, sacks: 2223, gallows: 2224, waterfall: 2225, stacked: 2234, dolmen: 2235, holds: 2236, tree: 2237, open: 2238, carved: 2240, exit: 2242, gate: 2255, rocks: 2257, queenDolmen: 2258 };
const DOOR = [2246, 2248, 2249];   // the bone door, with none, one or two bones in it
const AT = {
    bank: { x: 2655, z: 3283 }, shop: { x: 2767, z: 3120 }, anvil: { x: 2790, z: 3100 }, trufitus: { x: 2808, z: 3086 }, mosol: { x: 2884, z: 2951 }, mound: { x: 2920, z: 2999 }, trees: { x: 2915, z: 3091 },
    rubble: { x: 2888, z: 9374 }, rubbleBack: { x: 2887, z: 9284 }, books: { x: 2886, z: 9318 }, gallows: { x: 2935, z: 9324 }, sacks: { x: 2938, z: 9285 }, waterfall: { x: 2939, z: 9350 }, grave: { x: 2796, z: 3089 },
    climb: { x: 2795, z: 2979 }, stacked: { x: 2763, z: 2989 }, dolmen: { x: 2767, z: 9366 }, holds: { x: 2764, z: 9376 }, gate: { x: 2929, z: 9517 }, foot: { x: 2928, z: 9511 }, door: { x: 2893, z: 9480 }, queen: { x: 2893, z: 9486 },
};
export type Step = 'start' | 'mound' | 'temple' | 'door' | 'tomb' | 'rest';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [   // latest first: the older lines stay on the page
        [/QUEST COMPLETE/, 'done'], [/I have Rashiliyia's remains/i, 'rest'], [/better search it thoroughly|I need to find Rashiliyi?a's remains/i, 'tomb'],
        [/look for Rashiliyia's final resting place|this place out for possible clues/i, 'door'], [/cavern system I found might be/i, 'temple'], [/find the location of 'Ah Za Rhoon'/i, 'mound'], [/I can start this quest/i, 'start'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return step;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, slot, held, go, use, talk } = q, { river, rocks, isle, ...k } = karamja(sdk, q);
    const under = () => me().worldZ > 6000, east = k.east, inTomb = () => under() && me().worldZ > 9470 && me().worldX > 2880, onIsle = k.onIsle;
    const byQueen = () => me().worldZ > 9480 && me().worldZ < 9495 && Math.abs(me().worldX - 2893) < 7;   // the passage east of her room runs just as far north
    const wearing = (id: number) => sdk.getEquipment().some(e => e.id === id);
    /** Clicks something in the pack until `ok`, reading what it says. */
    async function press(id: number, ok: () => boolean, answers: RegExp[] = []) {
        for (let i = 0; i < 4 && !ok(); i++) { await sdk.sendUseItem(slot(id)!.slot); await q.listen(ok, answers); }
        await h.chat(answers); await bot.closeInterface();
    }

    // ---- Getting about ----
    async function cross() {
        if (under() || me().worldX > 2740 && me().worldZ < 3240) return;
        if (!near(AT.bank, 150)) await q.tele('camelot');
        await q.pack(AT.bank, [[ITEM.coins, 8000], [ITEM.law, 6], [ITEM.air, 40], [ITEM.bones, 3], [ITEM.shark, 10]], [ITEM.beads, ITEM.key, ITEM.shard, ITEM.belt, ITEM.wire]);
        await q.dress();
        await go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne);
    }
    /** The jungle shop sells every tool this quest wants, and there is an anvil down the path for the wire. */
    async function outfit(tools: [number, RegExp][]) {
        for (const [id, name] of tools) if (!(id === ITEM.candle && held(ITEM.litCandle))) await q.buy(id, 1, AT.shop, /^jiminua$/i, name);
    }
    async function wire() {
        if (held(ITEM.wire)) return;
        await outfit([[ITEM.hammer, /^hammer$/i], [ITEM.bar, /^bronze bar$/i]]);
        await go(AT.anvil, 'the anvil', 2);
        for (let i = 0; i < 4 && !held(ITEM.wire) && held(ITEM.bar); i++) {   // smithAtAnvil doesn't know wire: last column, fourth row
            const anvil = sdk.findNearbyLoc(/^anvil$/i);
            if (!anvil) throw new Error('no anvil');
            await sdk.sendUseItemOnLoc(slot(ITEM.bar)!.slot, anvil.x, anvil.z, anvil.id);
            if (await sdk.waitForCondition(s => s.interface.isOpen, 5_000).then(() => true, () => false)) await sdk.sendClickComponentWithOption(1123, 1, 3);
            await sdk.waitForCondition(() => held(ITEM.wire), 6_000).catch(() => {});
        }
        if (!held(ITEM.wire)) throw new Error(`no bronze wire: ${q.last()}`);
        await sdk.sendDropItem(slot(ITEM.hammer)!.slot); await sdk.waitForTicks(2);
    }
    async function to(t: Pt, what: string, d = 2) {
        if (under() && me().worldX > 2910 && me().worldZ < 9400) await leaveTemple();
        if (onIsle() && t.x > 2792) await rocks(false);
        if (t.x < 2909 && east() || t.x >= 2909 && !east()) await river(t.x >= 2909);
        await go(t, what, d);
    }
    async function leaveTemple() {
        if (me().worldZ < 9345) { await go(AT.rubbleBack, 'the rubble', 1); await use(LOC.rubble, 'the rubble', () => me().worldZ > 9345, [/wriggle/i], undefined, 2); }
        await go(AT.waterfall, 'the waterfall', 1); const t = sdk.getState()!.tick; await use(LOC.waterfall, 'the waterfall', () => !under(), [/follow the path/i], undefined, 2);
        await sdk.waitForCondition(s => s.gameMessages.some(m => m.tick >= t && /climb your way out/i.test(m.text)), 30_000).catch(() => {}); await sdk.waitForTicks(4);   // the river carries him to the west bank first
    }
    async function bervirius() {
        if (under() && me().worldX < 2800) return;
        if (!onIsle()) await to(AT.climb, 'the climbing rocks', 1);
        await isle(AT.stacked, 'the stacked rocks');
        await use(LOC.stacked, 'the stacked rocks', under, [/nothing nicer/i], undefined, 2);
    }
    async function leaveBervirius() { await go(AT.holds, 'the hand holds', 2); await use(LOC.holds, 'the hand holds', () => !under()); await sdk.waitForTicks(6); }
    /** Into the queen's tomb, through the gate with the beads on, to the foot of the rocks. */
    async function enterTomb() {
        if (!inTomb()) {
            if (under()) await leaveBervirius();
            await to(AT.trees, 'the palm trees', 2);
            await use(LOC.tree, 'the palm trees', () => sdk.getNearbyLocs().some(l => [LOC.carved, LOC.open].includes(l.id)), [], undefined, 2);
            await use(LOC.carved, 'the carved doors', () => sdk.getNearbyLocs().some(l => l.id === LOC.open), [], ITEM.key);
            await use(LOC.open, 'the hillside entrance', under);
        }
        if (!wearing(ITEM.beads)) { await bot.equipItem(slot(ITEM.beads)!); if (!wearing(ITEM.beads)) throw new Error('the beads will not go on'); }
        if (me().worldZ > 9516) { await go(AT.gate, 'the metal gate', 1); await use(LOC.gate, 'the metal gate', () => me().worldZ < 9516); }
        if (me().worldZ > 9511) await use(LOC.rocks, 'the tomb rocks', () => me().worldZ <= 9511);
    }
    async function leaveTomb() {
        if (byQueen()) { await go({ x: 2893, z: 9481 }, 'the bone door', 1); await bot.interactLoc((await sdk.scanNearbyLocs(8)).find(l => DOOR.includes(l.id) && l.z === 9480)!, 1); await sdk.waitForCondition(() => me().worldZ <= 9480, 6_000).catch(() => {}); }
        if (me().worldZ <= 9511) { await go(AT.foot, 'the tomb rocks', 1); await use(LOC.rocks, 'the tomb rocks', () => me().worldZ > 9511); }
        if (me().worldZ < 9517) await use(LOC.gate, 'the metal gate', () => me().worldZ > 9516);
        await go({ x: 2929, z: 9525 }, 'the way out', 2); await use(LOC.exit, 'the way out', () => !under(), [], ITEM.key);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            await cross();
            if (!held(ITEM.belt)) { await to(AT.mosol, 'Mosol Rei', 3); await talk(NPC.mosol, 'Mosol Rei', [/take the Wampum belt/i, /see the Shaman/i, /maybe you know someone/i, /legend you say/i, /why are the undead here/i, /what can we do/i, /who is she/i, /why do I need to run/i]); }
            await to(AT.trufitus, 'Trufitus', 3);
            await bot.useItemOnNpc(slot(ITEM.belt)!, sdk.getNearbyNpcs().find(n => n.id === NPC.trufitus)!);
            await q.listen(() => !held(ITEM.belt), [/seriously look/i, /going to search for/i, /said something about a legend/i, /why was it called/i]); await h.chat();
        },
        mound: async () => {
            await cross();
            if (!east()) { await wire(); await outfit([[ITEM.candle, /^candle$/i], [ITEM.tinderbox, /^tinderbox$/i], [ITEM.rope, /^rope$/i], [ITEM.spade, /^spade$/i], [ITEM.chisel, /^chisel$/i]]); }
            await to(AT.mound, 'the mound', 2);
            const now = () => sdk.getNearbyLocs().filter(l => near(l, 6)).map(l => l.id);
            for (let i = 0; i < 12 && !under(); i++) {
                const loc = [LOC.roped, LOC.fissure, LOC.mound].find(id => now().includes(id));
                if (loc === LOC.roped) await use(loc, 'the roped fissure', under, [/give it a go/i], undefined, 2);
                else if (loc === LOC.fissure) {
                    if (held(ITEM.candle)) await q.mix(ITEM.tinderbox, ITEM.candle, ITEM.litCandle);
                    const item = held(ITEM.litCandle) ? ITEM.litCandle : ITEM.rope;
                    await use(loc, 'the fissure', () => !held(item) || !now().includes(loc), [], item);
                } else if (loc) await use(loc, 'the mound', () => !now().includes(LOC.mound), [], ITEM.spade);
                else throw new Error(`no mound at ${h.pos()}`);
            }
        },
        temple: async () => {
            const text = await q.journal(JOURNAL), tattered = /I've read the tattered scroll/i.test(text), crumpled = /I read the crumpled scroll/i.test(text), body = [ITEM.zadimus, ITEM.shard, ITEM.key].some(held);
            if (!(tattered || held(ITEM.tattered)) || !(crumpled || held(ITEM.crumpled)) || !body) {
                if (!under()) { await cross(); await to(AT.mound, 'the mound', 2); await use(sdk.getNearbyLocs().some(l => l.id === LOC.roped) ? LOC.roped : LOC.mound, 'the fissure', under, [/give it a go/i], undefined, 2); }
                if (me().worldZ > 9345) { await go(AT.rubble, 'the rubble', 1); await use(LOC.rubble, 'the rubble', () => me().worldZ < 9345, [/wriggle/i], undefined, 2); }
                if (!tattered && !held(ITEM.tattered)) { await go(AT.books, 'the loose rocks', 1); await use(LOC.books, 'the loose rocks', () => held(ITEM.tattered), [/quite sure/i], undefined, 2); }
                if (!body) { await go(AT.gallows, 'the gallows', 1); await use(LOC.gallows, 'the gallows', () => held(ITEM.zadimus), [/something else on the corpse/i], undefined, 2); }
                if (!crumpled && !held(ITEM.crumpled)) { await go(AT.sacks, 'the sacks', 1); await use(LOC.sacks, 'the sacks', () => held(ITEM.crumpled), [], undefined, 2); }
            }
            for (const [id, read] of [[ITEM.tattered, tattered], [ITEM.crumpled, crumpled]] as const) if (!read) await press(id, () => (sdk.getState()!.interface as { isOpen: boolean }).isOpen, [/yes please/i]);
            if (under() && me().worldX > 2800) await leaveTemple();
            if (held(ITEM.zadimus)) { await to(AT.grave, "Zadimus's grave", 1); await press(ITEM.zadimus, () => held(ITEM.shard)); }
            await bervirius();
            await go(AT.dolmen, 'the dolmen', 1); await use(LOC.dolmen, 'the dolmen', () => held(ITEM.pommel) && held(624), [], undefined, 2);
        },
        door: async () => {
            if (held(ITEM.pommel)) await q.mix(ITEM.chisel, ITEM.pommel, ITEM.ivory);
            if (held(ITEM.ivory)) await q.mix(ITEM.wire, ITEM.ivory, ITEM.beads);
            if (!held(ITEM.beads) && !wearing(ITEM.beads)) throw new Error('no beads of the dead');
            if (under() && !inTomb()) await leaveBervirius();
            if (!held(ITEM.key)) {
                await to(AT.trees, 'the palm trees', 2);
                await use(LOC.tree, 'the palm trees', () => sdk.getNearbyLocs().some(l => l.id === LOC.carved), [], undefined, 2);
                const l = sdk.getNearbyLocs().find(l => l.id === LOC.carved)!;
                await sdk.sendInteractLoc(l.x, l.z, l.id, 2); await q.listen(() => false);
                await q.mix(ITEM.chisel, ITEM.shard, ITEM.key);
            }
            await enterTomb();
        },
        tomb: async () => {
            await enterTomb();
            if (!byQueen()) {
                await go(AT.door, 'the bone door', 1);
                const doorOp = async () => {
                    const l = (await sdk.scanNearbyLocs(6)).find(l => DOOR.includes(l.id) && l.z === 9480);
                    if (l && held(ITEM.bones)) await sdk.sendUseItemOnLoc(slot(ITEM.bones)!.slot, l.x, l.z, l.id); else if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1);
                    await q.listen(byQueen);
                };
                for (let i = 0; i < 8 && !byQueen(); i++) {   // the door takes three bones, and the tomb's own dead carry them
                    await go(AT.door, 'the bone door', 1); await doorOp();
                    for (let j = 0; j < 80 && !byQueen() && !held(ITEM.bones); j++) {
                        await q.eat();
                        const drop = sdk.getGroundItems().find(g => g.id === ITEM.bones && near(g, 20));
                        if (drop) { await bot.pickupItem(drop); continue; }
                        const n = sdk.getNearbyNpcs().filter(n => NPC.undead.includes(n.id) && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
                        if (n && !me().combat?.inCombat) await bot.attack(n);
                        await sdk.waitForTicks(4);
                    }
                }
                if (!byQueen()) throw new Error('the bone door stays shut');
            }
            const boss = () => sdk.getNearbyNpcs().find(n => NPC.naz.includes(n.id) && n.hp !== 0);
            for (let i = 0; i < 12 && !held(ITEM.queen); i++) {
                const n = boss();
                if (n) { await q.fight(n.id, 'Nazastarool', () => !sdk.getNearbyNpcs().some(x => x.id === n.id && x.hp !== 0)); await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {}); await h.chat(); continue; }
                await go(AT.queen, "the queen's dolmen", 2);
                while (h.freeSlots() < 1) { await bot.eatFood(slot(ITEM.shark)!); await sdk.waitForTicks(2); }
                const d = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.queenDolmen);
                if (d) await sdk.sendInteractLoc(d.x, d.z, d.id, 2);
                await q.listen(() => held(ITEM.queen) || !!boss());
            }
            if (!held(ITEM.queen)) throw new Error("no queen's remains");
        },
        rest: async () => {
            if (inTomb()) await leaveTomb();
            await cross(); await bervirius();
            await go(AT.dolmen, 'the dolmen', 1); await use(LOC.dolmen, 'the dolmen', () => !held(ITEM.queen), [], ITEM.queen); await sdk.waitForTicks(8);
        },
    });
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
