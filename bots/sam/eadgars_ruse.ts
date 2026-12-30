import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { trollheim } from '../shared/trollheim';

// Eadgar's Ruse, start to finish (after Troll Stronghold, with Eadgar let out of his cell). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/eadgars_ruse.ts
// Two climbs: one with the parrot and the scarecrow's stuffing, one with the dirty robe (only lent out after Eadgar asks for it) and the potion.
const JOURNAL = 8679, SHARK = 385, BOOTS = 3105;
const ID = {
    law: 563, air: 556, water: 555, coins: 995, logs: 1511, knife: 946, tinder: 590, pestle: 233, vial: 227, dirtyRanarr: 207, ranarr: 257, ranarrVial: 99, vodka: 2015, pineapple: 2114, chunks: 2116, chicken: 2138, grain: 1947,
    goutweed: 3261, thistle: 3262, dried: 3263, ground: 3264, potion: 3265, parrot: 3266, robe: 3267, fakeMan: 3268, key: 3269, alcoChunks: 3270,
};
const NPC = { sanfew: 454, cook: 1151, tegid: 1213, thistle: 1214, pete: 1216, chicken: [41, 1017] };
const LOC = { sanfewStairs: 1738, gate: 190, treeDoor: 1967, treeLadder: 1747, treeLadderMid: 1748, hatch: 4043, wheat: 313, stile: 993, fire: 2732, up: 3788, down: 3789, prison: 3780, topExit: [3772, 3773, 3774], eadgarIn: 3759, eadgarOut: 3760, rack: 3821, drawers: 3816, drawersOpen: 3817, storeDoor: 3810, crate: 3822 };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    gnomeGate: [0, 2726, 3490, 2461, 3380], treeDoor: [0, 2461, 3387, 2465, 3490], heckel: [1, 2466, 3494, 2492, 3488], pete: [0, 2461, 3380, 2611, 3284], hatch: [0, 2611, 3284, 2610, 3287], wheat: [0, 2611, 3284, 2637, 3350],
    knife: [0, 2726, 3490, 2704, 3475], tegid: [0, 2965, 3380, 2912, 3419], sanfew: [0, 2965, 3380, 2900, 3428], eadgar: [0, 2840, 3690, 2893, 3671], eadgarInside: [2, 2893, 10074, 2891, 10085], thistles: [0, 2893, 3671, 2891, 3677],
    rack: [0, 2850, 10107, 2829, 10095], cook: [1, 2841, 10108, 2845, 10057], drawers: [1, 2845, 10057, 2851, 10050], storeStairs: [1, 2851, 10050, 2852, 10060], storeDoor: [0, 2852, 10064, 2869, 10084], crate: [0, 2865, 10088, 2858, 10074],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'cook' | 'eadgar' | 'hide' | 'items' | 'potion' | 'rack' | 'key' | 'goutweed' | 'sanfew';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/I can start this quest/i, 'start'], [/collect my reward/i, 'sanfew'], [/sneak in and get some/i, 'goutweed'], [/get the key to the storeroom/i, 'key'], [/give the fake man/i, 'cook'],
        [/should go tell Eadgar/i, 'eadgar'], [/need to fetch the parrot back/i, 'rack'], [/made the Troll potion\. I should go give it/i, 'eadgar'], [/need to make a troll truth potion/i, 'potion'], [/still need to bring him/i, 'items'],
        [/find out the rest of/i, 'eadgar'], [/need to hide the parrot/i, 'hide'], [/bring Eadgar a parrot/i, 'eadgar'], [/need to get a tasty human/i, 'eadgar'], [/need to find out where to get Goutweed/i, 'cook']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}
/** What Eadgar still wants for his scarecrow. Before he asks, that is all of it but the robe. */
export function wanted(text: string) {
    if (/wants to make a fake human to give the troll cook\. I gave/i.test(text)) return { logs: 0, chicken: 0, grain: 0, robe: false };
    const list = text.match(/still need to bring him:(.*)/i)?.[1];
    if (list === undefined) return { logs: 1, chicken: 5, grain: 10, robe: false };
    return { logs: Number(/logs/i.test(list)), chicken: Number(list.match(/(\d+) raw chicken/i)?.[1] ?? 0), grain: Number(list.match(/(\d+) shea/i)?.[1] ?? 0), robe: /dirty clothes/i.test(list) };
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { at, leg, inside, enter, toCells, leaveCells, floorOne } = trollheim(bot, sdk, q);
    const SEERS = { x: 2726, z: 3491 };
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    let page = '';
    async function catchParrot() {
        await go('gnomeGate', 2); await q.use(LOC.gate, 'the gnome gate', () => at().z >= 3385, [/OK then/i]);
        await go('treeDoor'); await q.use(LOC.treeDoor, 'the tree door', () => at().z >= 3493); await q.use(LOC.treeLadder, 'the ladder', () => at().level === 1);
        await q.buy(ID.vodka, 1, { x: 2492, z: 3488 }, /heckel funch/i, /^vodka$/i); await q.buy(ID.pineapple, 1, { x: 2492, z: 3488 }, /heckel funch/i, /^pineapple$/i);
        await q.go({ x: 2466, z: 3494 }, 'the ladder', 1); await q.use(LOC.treeLadderMid, 'the ladder', () => at().level === 0, [], undefined, 3);
        await q.go({ x: 2465, z: 3494 }, 'the tree door', 1); await q.use(LOC.treeDoor, 'the tree door', () => at().z <= 3491);
        await q.go({ x: 2461, z: 3386 }, 'the gnome gate', 1); await q.use(LOC.gate, 'the gnome gate', () => at().z <= 3383);
        await go('pete', 2); await q.talk(NPC.pete, 'Parroty Pete', [/when did you add it/i]); await q.talk(NPC.pete, 'Parroty Pete', [/what do you feed them/i]);
        for (let i = 0; i < 4 && !q.held(ID.chunks); i++) { await sdk.sendUseItemOnItem(q.slot(ID.knife)!.slot, q.slot(ID.pineapple)!.slot); await q.listen(() => q.held(ID.chunks), [/dice/i, /chunk/i]); }
        await q.mix(ID.chunks, ID.vodka, ID.alcoChunks);
        await go('hatch'); await q.use(LOC.hatch, 'the parrot', () => q.held(ID.parrot), [], ID.alcoChunks);
        await sdk.sendDropItem(q.slot(ID.knife)!.slot); await sdk.waitForTicks(1);
        console.log('caught the parrot');
    }
    /** From Seers' bank to Burthorpe's side with whatever this stage of the quest wants. */
    async function kit() {
        const w = wanted(page), brew = !/gave Eadgar everything he needed/i.test(page) ? w.robe : /need to make a troll truth potion/i.test(page), parrot = /tasty human|bring Eadgar a parrot|need to find out where/i.test(page) && !/got the parrot Eadgar wanted/i.test(page);
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        const items: [number, number][] = [[ID.law, 3], [ID.air, 20], [ID.water, 2], [ID.coins, 1500]];
        if (w.logs || brew) items.push([ID.logs, w.logs + Number(brew)]);
        if (brew) items.push([ID.pestle, 1], [ID.tinder, 1]);
        await q.pack(SEERS, [...items, [SHARK, w.grain || w.chicken ? 6 : 14]], [BOOTS, ID.parrot, ID.robe, ID.potion, ID.ranarrVial, ID.fakeMan, ID.key]);
        if (brew && !q.held(ID.ranarrVial) && !q.held(ID.potion)) {
            await bot.openBank(); await q.take(ID.vial, 1); await q.take(ID.dirtyRanarr, 1); await bot.closeBank();
            await sdk.sendUseItem(q.slot(ID.dirtyRanarr)!.slot); await sdk.waitForCondition(() => q.held(ID.ranarr), 5_000).catch(() => {});
            await q.mix(ID.ranarr, ID.vial, ID.ranarrVial);
        }
        if (parrot && !q.held(ID.parrot)) { await q.pickUp(ID.knife, { x: 2704, z: 3475 }, 'a knife'); await catchParrot(); }
        if (w.grain) {
            const field = () => q.me().worldX > 2638 && q.me().worldZ < 3355;
            await go('wheat', 1); await q.use(LOC.stile, 'the stile', field);
            for (let i = 0; i < 40 && count(ID.grain) < w.grain; i++) {
                const n = count(ID.grain), l = (await sdk.scanNearbyLocs(10)).filter(l => l.id === LOC.wheat && l.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
                if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 2);
                await sdk.waitForCondition(() => count(ID.grain) > n, 5_000).catch(() => {});
            }
            if (count(ID.grain) < w.grain) throw new Error(`only ${count(ID.grain)} grain: ${q.last()}`);
            await q.use(LOC.stile, 'the stile', () => !field());
        }
        await q.tele('falador');
        if (w.robe && !q.held(ID.robe)) { await go('tegid', 2); await q.talk(NPC.tegid, 'Tegid', [/Sanfew won't be happy/i]); if (!q.held(ID.robe)) throw new Error('no robe'); }
    }
    /** Tenzing's hens are the scarecrow's chicken. */
    async function yard() {
        const need = wanted(page).chicken;
        for (let i = 0; i < 60 && count(ID.chicken) < need; i++) {
            const n = count(ID.chicken), meat = sdk.getGroundItems().filter(g => g.id === ID.chicken && g.distance < 8)[0], hen = sdk.getNearbyNpcs().filter(n => NPC.chicken.includes(n.id) && n.hp !== 0 && n.distance < 8 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (meat) await bot.pickupItem(meat); else if (hen && !q.me().combat?.inCombat) await bot.attack(hen);
            await sdk.waitForCondition(() => count(ID.chicken) > n || sdk.getGroundItems().some(g => g.id === ID.chicken), 4_000).catch(() => {});
        }
        if (count(ID.chicken) < need) throw new Error(`only ${count(ID.chicken)} chickens`);
    }
    const up = () => enter(kit, yard);
    const cave = () => at().z > 10040 && at().x > 2870;
    /** Out of Eadgar's cave, or out of the stronghold from any floor, onto the mountain. */
    async function outside() {
        if (cave()) await q.go({ x: 2891, z: 10076 }, 'the end of the cave', 1);
        if (cave()) return q.use(LOC.eadgarOut, "the way out of Eadgar's", () => at().z < 9000);
        if (!inside()) return;
        await leaveCells();
        if (at().level === 1) {
            await q.go({ x: 2841, z: 10108 }, 'the stairs', 1); await q.use(LOC.up, 'the stairs', () => at().level === 2);
        }
        await q.go({ x: 2837, z: 10090 }, 'the front door', 1);
        const door = (await sdk.scanNearbyLocs(8)).find(l => LOC.topExit.includes(l.id));
        if (!door) throw new Error('no front door');
        await q.use(door.id, 'the front door', () => at().z < 9000);
    }
    async function eadgar() {
        if (!cave()) {
            if (inside() || at().z > 3655) await outside(); else { await up(); await outside(); }
            await brew(); await go('eadgar'); await q.use(LOC.eadgarIn, "Eadgar's cave", cave);
        }
        await go('eadgarInside');
        await q.talk(1113, 'Eadgar', [/need to find some goutweed/i, /be right back/i, /no thanks, eadgar/i, /^more$/i]);
        if (cave()) await outside();
    }
    /** Troll truth potion: a thistle from the slopes, dried on a fire, ground, into the ranarr vial. */
    async function brew() {
        if (!/need to make a troll truth potion/i.test(page) || q.held(ID.potion)) return;
        await go('thistles', 2);
        for (let i = 0; i < 20 && ![ID.thistle, ID.dried, ID.ground].some(q.held); i++) {
            const n = sdk.getNearbyNpcs().find(n => n.id === NPC.thistle);
            if (n) await bot.interactNpc(n, /pick/i); else await q.go({ x: 2888 + (i % 3) * 5, z: 3672 + (i % 2) * 8 }, 'a thistle', 4);
            await sdk.waitForCondition(() => q.held(ID.thistle), 5_000).catch(() => {});
        }
        if (q.held(ID.thistle)) {
            const lit = async () => (await sdk.scanNearbyLocs(6)).some(l => l.id === LOC.fire);
            for (let i = 0; i < 12 && q.held(ID.logs) && !await lit(); i++) {   // no fire on a tile with grass or rock on it
                if (i) await q.go({ x: 2886 + (i % 4) * 2, z: 3673 + (i % 3) * 2 }, 'a bare patch', 1);
                await bot.burnLogs(q.slot(ID.logs)!); await sdk.waitForTicks(2);
            }
            await q.use(LOC.fire, 'a dried thistle', () => q.held(ID.dried), [], ID.thistle);
        }
        if (q.held(ID.dried)) await q.mix(ID.pestle, ID.dried, ID.ground);
        await q.mix(ID.ground, ID.ranarrVial, ID.potion);
    }
    const back = async () => { if (cave()) await outside(); };

    await q.follow<Step>(async () => readJournal(page = await q.journal(JOURNAL)), {
        start: async () => { await q.tele('falador'); await sanfew([/more work for me/i, /I'll do it/i]); },
        cook: async () => { await back(); await floorOne(kit, yard); await go('cook'); await q.talk(NPC.cook, 'Burntmeat', [/where can I get some goutweed/i]); },
        eadgar,
        hide: async () => { await back(); await up(); await toCells(kit); await go('rack'); await q.use(LOC.rack, 'the rack', () => !q.held(ID.parrot), [], ID.parrot); },
        items: async () => { if (cave() || inside() || at().z > 3655) await q.tele('camelot'); await eadgar(); },
        potion: eadgar,
        rack: async () => { await back(); await up(); await toCells(kit); await go('rack'); await q.use(LOC.rack, 'the rack', () => q.held(ID.parrot)); },
        key: async () => {
            await back(); await floorOne(kit, yard); await go('drawers');
            for (let i = 0; i < 8 && !q.held(ID.key); i++) {
                const open = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.drawersOpen), shut = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.drawers);
                if (open) await sdk.sendInteractLoc(open.x, open.z, open.id, 2); else if (shut) await sdk.sendInteractLoc(shut.x, shut.z, shut.id, 1);
                await sdk.waitForCondition(() => q.held(ID.key), 4_000).catch(() => {});
            }
            if (!q.held(ID.key)) throw new Error(`no key: ${q.last()}`);
            await toStore();
        },
        goutweed: async () => {
            await toStore();
            // The guards only knock him back to the door, so he keeps going until he has it.
            for (let i = 0; i < 60 && !q.held(ID.goutweed); i++) {
                await q.eat(35);
                if (!q.near({ x: 2858, z: 10074 }, 2)) await bot.walkTo(2858, 10074, 1);
                else { const l = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.crate); if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForCondition(() => q.held(ID.goutweed) || sdk.getState()!.dialog.isOpen, 4_000).catch(() => {}); }
            }
            if (!q.held(ID.goutweed)) throw new Error('no goutweed');
            await sdk.waitForTicks(6); console.log(`goutweed, hp ${q.me().hp}`);
        },
        sanfew: async () => { await q.tele('falador'); await sanfew([]); },
    });
    async function toStore() {
        if (at().level === 0 && inside() && at().x >= 2850 && at().z < 10095) return door();
        await floorOne(kit, yard); await go('storeStairs'); await q.use(LOC.down, 'the storeroom stairs', () => at().level === 0); await door();
    }
    async function door() { if (at().z <= 10084 && !q.near({ x: 2858, z: 10074 }, 3)) { await go('storeDoor'); await q.use(LOC.storeDoor, 'the storeroom', () => at().z >= 10085); } }
    async function sanfew(answers: RegExp[]) { await go('sanfew', 2); await q.use(LOC.sanfewStairs, "Sanfew's stairs", () => at().level === 1); await q.talk(NPC.sanfew, 'Sanfew', answers); }
}, { timeout: 150 * 60_000 });
