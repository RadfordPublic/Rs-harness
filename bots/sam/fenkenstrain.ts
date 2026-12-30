import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { morytania } from '../shared/morytania';

// Creature of Fenkenstrain, start to finish (after Priest in Peril). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/fenkenstrain.ts
const JOURNAL = 12129, SHARK = 385, GEAR = [1163, 552, 1305, 1127, 1079];   // the amulet of ghostspeak instead of strength, for the headless gardener
const ID = { law: 563, air: 556, water: 555, fire: 554, coins: 995, spade: 952, needle: 1733, thread: 1734, hammer: 2347, bronze: 2349, silver: 2355, wire: 1794, star: 4183, caveKey: 4184, marble: 4187, obsidian: 4188, cane: 4189, brush: 4190, brush1: 4191, brush2: 4192, brush3: 4193, torso: 4194, arms: 4195, legs: 4196, emptyHead: 4197, head: 4198, brain: 4199, mould: 4200, conductor: 4201 };
const NPC = { fenkenstrain: 1670, gardener: 1675, creature: 1673, experiment: 1676 };   // the first three as they are shown: the server swaps them for these
const LOC = { stairs: 5206, stairsDown: 5207, ladder: 1747, ladderDown: 1746, caveLadder: 1757, books: 5166, stone: 5167, caveDoor: 5170, towerDoor: 5172, shedDoor: 5174, cupboard: 5156, cupboardOpen: 5157, canes: 5158, chimney: 5165, roofDoor: 5183, conductor: 5176, furnace: 2781 };
const GRAVES: [number, number, number][] = [[ID.torso, 3502, 3576], [ID.arms, 3504, 3577], [ID.legs, 3506, 3576]];
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    silver: [0, 2757, 3478, 2658, 3316], shantay: [0, 3222, 3218, 3304, 3122], anvil: [0, 3212, 3424, 3187, 3425], brain: [0, 3425, 3485, 3492, 3476], headGrave: [0, 3492, 3476, 3608, 3490], furnace: [0, 2965, 3380, 2973, 3370],
    doctor: [0, 3425, 3485, 3551, 3549], gardener: [0, 3551, 3549, 3551, 3560], shed: [0, 3551, 3560, 3548, 3565], canes: [0, 3551, 3560, 3551, 3563], stairs: [0, 3551, 3549, 3537, 3550],
    west: [1, 3537, 3555, 3542, 3557], east: [1, 3537, 3555, 3555, 3557], chimney: [1, 3537, 3555, 3543, 3555], roofDoor: [1, 3537, 3555, 3549, 3544], tower: [1, 3537, 3555, 3548, 3551], landing: [1, 3549, 3544, 3537, 3555],
    stone: [0, 3551, 3549, 3577, 3527], caveDoor: [0, 3577, 9927, 3511, 9957], experiment: [0, 3511, 9957, 3529, 9967], caveOut: [0, 3511, 9957, 3577, 9927], graves: [0, 3504, 3570, 3504, 3575], westStone: [0, 3504, 3575, 3505, 3570], caveLadder: [0, 3509, 9957, 3504, 9969],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'parts' | 'needle' | 'conductor' | 'worked' | 'creature' | 'ring';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/find a way to stop Fenkenstrain/i, 'ring'], [/go up the Tower to destroy it/i, 'creature'], [/Fenkenstrain wants to talk to me/i, 'worked'], [/ordered me to repair the lightning/i, 'conductor'], [/I need to bring Fenkenstrain a needle/i, 'needle'],
        [/I need to find these body parts/i, 'parts'], [/I can start this quest|speak to Dr Fenkenstrain/i, 'start']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), mory = morytania(bot, sdk), { me, held } = q;
    const SEERS = { x: 2726, z: 3491 }, TEMPLE = { x: 3405, z: 3507 };
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const cave = () => me().worldZ > 9900 && me().worldX > 3470, castle = () => me().worldX > 3520 && me().worldX < 3570 && me().worldZ > 3525 && me().worldZ < 3570;
    const HAVE = Object.entries(ID).filter(([, id]) => id >= ID.star || id === ID.silver).map(([, id]) => id);

    async function kit() {
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress(GEAR);
        await q.pack(SEERS, [[ID.law, 8], [ID.air, 40], [ID.fire, 8], [ID.water, 3], [557, 2], [ID.coins, 5000], [ID.spade, 1], [SHARK, 5]], [...HAVE, ID.wire, ID.wire, ID.wire, ID.needle]);
        if (!(await bot.openBank()).success) throw new Error("the bank won't open"); await q.take(ID.thread, 5, false); await q.take(ID.hammer, 1); await bot.closeBank();
    }
    /** Silver for the conductor and wire for the brush, unless that is already behind him. */
    async function supplies() {
        if (held(ID.conductor)) return;
        await kit();
        if (!held(ID.silver)) await q.buy(ID.silver, 1, { x: 2658, z: 3316 }, /^silver merchant$/i, /^silver bar$/i);
        if (held(ID.mould) || held(ID.brush3) || count(ID.wire) >= 3) return;
        await q.tele('lumbridge'); await q.buy(ID.bronze, 3 - count(ID.wire), { x: 3304, z: 3122 }, /^shantay$/i, /^bronze bar$/i);
        await q.tele('varrock'); await go('anvil', 2);
        for (let i = 0; i < 6 && count(ID.wire) < 3; i++) await bot.smithAtAnvil('bronze nails', { timeout: 10_000 });   // bronze has wire in the slot where steel has nails
        if (count(ID.wire) < 3) throw new Error(`no bronze wire: ${q.last()}`);
    }
    async function toMorytania() {
        if (castle() || cave() || mory.there()) return;
        if (!mory.below() && !q.near(TEMPLE, 120)) { if (count(ID.law) < 2 || !held(ID.fire)) await kit(); await q.tele('varrock'); }
        await mory.cross(true);
    }
    /** Tries a door as it is; if it holds, gets what opens it and goes through. */
    async function through(id: number, p: Place, what: string, past: () => boolean, unlock: () => Promise<unknown>) {
        await go(p);
        const l = (await sdk.scanNearbyLocs(8)).filter(l => l.id === id).sort((a, b) => a.distance - b.distance)[0];
        if (l) await sdk.sendInteractLoc(l.x, l.z, id, 1);
        await sdk.waitForCondition(past, 6_000).catch(() => {}); await q.h.chat();
        if (past()) return;
        await unlock(); await go(p); await q.use(id, what, past);
    }
    async function leaveCave() {
        if (!cave()) return;
        if (me().worldX < 3511) await q.use(LOC.caveDoor, 'the mausoleum door', () => me().worldX >= 3511);
        await go('caveOut'); await q.use(LOC.caveLadder, 'the ladder', () => !cave());
    }
    async function ground() {
        await leaveCave(); await toMorytania();
        if (!castle()) { await go('doctor', 2); return; }
        if (me().level === 2) await q.use(LOC.ladderDown, 'the ladder', () => me().level === 1);
        if (me().level === 1) {
            if (me().worldZ < 3543) await q.use(LOC.roofDoor, 'the roof door', () => me().worldZ >= 3543);
            else if (Math.abs(me().worldX - 3548) <= 2 && me().worldZ >= 3552 && me().worldZ <= 3556) await q.use(LOC.towerDoor, 'the tower door', () => me().worldZ < 3552);
            await go('landing'); await q.use(LOC.stairsDown, 'the stairs', () => me().level === 0);
        }
        if (me().worldX < 3548 && me().worldZ > 3561) await q.use(LOC.shedDoor, 'the shed door', () => me().worldX >= 3548);
    }
    const upstairs = async () => { if (castle() && me().level === 1) return; await ground(); await go('stairs'); await q.use(LOC.stairs, 'the stairs', () => me().level === 1); };
    const doctor = async (answers: RegExp[] = []) => { await ground(); await go('doctor', 3); await q.talk(NPC.fenkenstrain, 'Fenkenstrain', answers); };

    async function starAmulet() {
        if (held(ID.star)) return;
        await upstairs();
        if (!held(ID.marble)) { await go('west'); await q.use(LOC.books, 'the west bookcase', () => held(ID.marble), [/joy of gravedigging/i]); }
        if (!held(ID.obsidian)) { await go('east'); await q.use(LOC.books, 'the east bookcase', () => held(ID.obsidian), [/maggot avoidance/i]); }
        await q.mix(ID.marble, ID.obsidian, ID.star);
        await ground();
    }
    async function dig(part: number, x: number, z: number) {
        for (let i = 0; i < 4 && !held(part); i++) {
            const grave = (await sdk.scanNearbyLocs(12)).find(l => l.x === x && l.z === z && /grave/i.test(l.name));
            if (!grave) throw new Error(`no grave at ${x}, ${z}`);
            await sdk.sendInteractLoc(x, z, grave.id, 2);
            await sdk.waitForCondition(() => held(part), 12_000).catch(() => {}); await q.h.chat();
        }
        if (!held(part)) throw new Error(`grave ${x}, ${z} gave nothing: ${q.last()}`);
    }
    async function parts() {
        if (!held(ID.head)) {
            if (!cave()) await toMorytania();
            if (!held(ID.brain)) {
                await go('brain');
                for (let i = 0; i < 4 && !held(ID.brain); i++) { await sdk.sendPickup(3492, 3474, ID.brain); await q.listen(() => held(ID.brain), [/i'll buy one/i]); }
                if (!held(ID.brain)) throw new Error(`no brain: ${q.last()}`);
            }
            if (!held(ID.emptyHead)) { await go('headGrave'); await dig(ID.emptyHead, 3608, 3491); }
            await q.mix(ID.brain, ID.emptyHead, ID.head);
        }
        if (GRAVES.some(([part]) => !held(part))) {
            if (!cave()) {
                await ground();
                await through(LOC.stone, 'stone', 'the memorial stone', cave, async () => { await starAmulet(); await go('stone'); await q.use(LOC.stone, 'the memorial stone', () => !held(ID.star), [], ID.star); });
            }
            await through(LOC.caveDoor, 'caveDoor', 'the mausoleum door', () => me().worldX < 3511, async () => {
                await go('experiment', 4);
                const key = () => sdk.getGroundItems().find(g => g.id === ID.caveKey);
                await q.fight(NPC.experiment, 'the experiment', () => held(ID.caveKey) || !!key());
                for (let i = 0; i < 5 && !held(ID.caveKey); i++) { const k = key(); if (k) await bot.pickupItem(k); await sdk.waitForTicks(2); }
                if (!held(ID.caveKey)) throw new Error('the key got away');
            });
            await go('caveLadder'); await q.use(LOC.caveLadder, 'the ladder', () => !cave());
            await go('graves');
            for (const [part, x, z] of GRAVES) await dig(part, x, z);
            await go('westStone'); await q.use(LOC.stone, 'the memorial stone', cave);
        }
        console.log('all the parts'); await doctor([/some body parts/i]);
    }
    async function conductor() {
        if (!held(ID.conductor)) {
            if (!held(ID.mould)) {
                if (!held(ID.brush3)) {
                    if (count(ID.wire) < 3) await supplies();
                    await ground();
                    await through(LOC.shedDoor, 'shed', 'the shed door', () => me().worldX < 3548, async () => { await go('gardener', 3); await q.talk(NPC.gardener, 'the gardener', [/key to the shed/i]); });
                    for (let i = 0; i < 6 && !held(ID.brush); i++) {
                        const near = await sdk.scanNearbyLocs(8), open = near.find(l => l.id === LOC.cupboardOpen), l = open ?? near.find(l => l.id === LOC.cupboard);
                        if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, open ? 2 : 1);
                        await sdk.waitForTicks(4); await q.h.chat();
                    }
                    await ground(); await go('canes');
                    await q.use(LOC.canes, 'three canes', () => count(ID.cane) >= 3);
                    await q.mix(ID.cane, ID.brush, ID.brush1); await q.mix(ID.cane, ID.brush1, ID.brush2); await q.mix(ID.cane, ID.brush2, ID.brush3);
                }
                await upstairs(); await go('chimney'); await q.use(LOC.chimney, 'the chimney', () => held(ID.mould), [], ID.brush3);
            }
            if (!held(ID.silver)) await supplies();
            await q.tele('falador'); await go('furnace', 2); await q.use(LOC.furnace, 'the conductor', () => held(ID.conductor), [/lightning conductor/i], ID.silver);
        }
        await upstairs(); await go('roofDoor'); await q.use(LOC.roofDoor, 'the roof door', () => me().worldZ < 3543);
        await q.use(LOC.ladder, 'the roof ladder', () => me().level === 2); await q.use(LOC.conductor, 'the lightning conductor', () => !held(ID.conductor));
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await supplies(); await doctor([/what job/i, /^yes\.?$/i, /braindead/i, /grave-digging/i]); },
        parts,
        needle: async () => { if (!held(ID.needle) || count(ID.thread) < 5) await kit(); await doctor(); },
        conductor,
        worked: () => doctor(),
        creature: async () => {
            await upstairs(); await through(LOC.towerDoor, 'tower', 'the tower door', () => me().worldZ >= 3552, () => doctor().then(upstairs));
            await q.use(LOC.ladder, 'the tower ladder', () => me().level === 2); await q.talk(NPC.creature, 'the creature');
        },
        ring: async () => {
            await ground(); await go('doctor', 3);
            const n = sdk.getNearbyNpcs().find(n => n.id === NPC.fenkenstrain);
            if (n) await sdk.sendInteractNpc(n.index, 3);
            await sdk.waitForTicks(6);
        },
    });
}, { timeout: 120 * 60_000 });
