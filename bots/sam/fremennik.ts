import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// The Fremennik Trials, start to finish: seven votes, one trial each. The journal says which are in, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/fremennik.ts
const JOURNAL = 10115, SHARK = 385, LONGSWORD = 1305;
const ID = {
    coins: 995, law: 563, air: 556, knife: 946, tinder: 590, axe: 1359, beer: 1917, harpoon: 311, rawShark: 383, potato: 1942, onion: 1957, cabbage: 1965, rock: 3695,
    fleece: 3693, wool: 3694, branch: 3692, unstrung: 3688, strung: 3689, enchanted: 3690, talisman: 3697, draugen: 3696, keg: 3711, lowKeg: 3712, cracker: 3713, lit: 3714,
    promise: 3709, flower: 3698,
};
const NPC = { brundt: 1294, sigli: 1281, reveller: 1286, thorvald: 1289, peer: 1288, olaf: 1269, sigmund: 1282, sailor: 1304, fisher: 1302, barkeep: 1300, clothes: 1301, weapons: 1303, swensen: 1283, askeladden: 1295, lalli: 1270, workman: 1287, salesman: 820, barman: 737, draugen: 1279 };
type Who = keyof typeof NPC;
const KOSCHEI = [1290, 1291, 1292, 1293];
const LOC = { mazeIn: 4158, mazeOut: 4160, cauldron: 4149, tree: 4142, altar: 4141, backstage: 4148, down: 4187, up: 4188, upstairs: 4189, pipe: 4162, wheel: 2644, wheelUp: 1747, potato: 312, cabbage: 1161, onion: 3366 };
/** The seer's house. */
const HOUSE = { door: 4165, up: 4163, trapdoor: 4174, trapdoorOpen: 4173, books: 4171, chest: 4167, chestOpen: 4168, unicorn: 4181, bull: 4182, tap: 4176, drain: 4175, ice: 4169, cupboard: 4177, cupboardOpen: 4178, scales: 4170, range: 4172, mural: 4179, out: 4166 };
const IT = { bucket: [3727, 3726, 3725, 3724, 3723, 3722], jug: [3732, 3731, 3730, 3729], vase: 3734, vaseWater: 3735, vaseLid: 3740, lid: 3737, ice: 3741, key: 3745, herring: 3742, splat: 3746, red: 3743, plain: 3744 } as const;

/** Where he walks: [level, x, z]. */
export const AT: Record<Who | 'mazeIn' | 'bank' | 'field' | 'cauldron' | 'tree' | 'altar' | 'pipe' | 'keg' | 'stageDoor' | 'warrior' | 'seerDoor' | 'knife' | 'fish' | 'harry', [number, number, number]> = {
    brundt: [0, 2659, 3668], sigli: [0, 2660, 3654], reveller: [0, 2660, 3672], thorvald: [0, 2666, 3692], peer: [0, 2633, 3669], olaf: [0, 2673, 3682], sigmund: [0, 2641, 3679], sailor: [0, 2629, 3692], fisher: [0, 2641, 3698], barkeep: [0, 2662, 3674],
    clothes: [0, 2625, 3674], weapons: [0, 2663, 3693], swensen: [0, 2646, 3659], askeladden: [0, 2658, 3659], lalli: [0, 2771, 3621], workman: [0, 2655, 3591], salesman: [0, 2695, 3494], barman: [0, 2691, 3493], draugen: [0, 2712, 3712],
    mazeIn: [0, 2644, 3658], bank: [0, 2726, 3491], field: [0, 2681, 3653], cauldron: [0, 2772, 3622], tree: [0, 2738, 3637], altar: [0, 2627, 3597], pipe: [0, 2664, 3674], keg: [0, 2660, 3675], stageDoor: [0, 2668, 3683], warrior: [0, 2666, 3694], seerDoor: [0, 2631, 3668], knife: [0, 2704, 3475], fish: [0, 2846, 3430], harry: [0, 2834, 3444],
};
/** The maze: each right portal and where it puts him, then the ladder out. */
export const MAZE: [number, [number, number], [number, number]][] = [
    [4150, [2631, 10002], [2642, 10017]], [4151, [2639, 10015], [2651, 10004]], [4152, [2656, 10004], [2667, 10015]], [4153, [2665, 10018], [2630, 10028]], [4154, [2630, 10023], [2653, 10035]], [4155, [2656, 10037], [2668, 10026]], [4156, [2666, 10029], [2665, 10038]],
];
/** Who wants what from whom, in the order the merchant's flower is traced; [what the person gives in the end]. */
export const TRADES: [Who, number][] = [['sailor', ID.flower], ['olaf', 3699], ['clothes', 3700], ['brundt', 3708], ['sigli', 3701], ['weapons', 3702], ['fisher', 3703], ['swensen', 3704], ['peer', 3705], ['thorvald', 3710], ['reveller', 3706], ['barkeep', 3707]];

const TRIALS = { Navigator: 'swensen', Merchant: 'sigmund', Hunter: 'sigli', Bard: 'olaf', Reveller: 'reveller', Warrior: 'thorvald', Seer: 'peer' } as const;
type Trial = keyof typeof TRIALS;
/** What the page says of each trial, in the order he does them. */
export const trials = (text: string) => (Object.keys(TRIALS) as Trial[]).map(t => [t, new RegExp(`I now have the ${t}'s vote`, 'i').test(text) ? 'won' : new RegExp(`The ${t} will vote for me`, 'i').test(text) ? 'going' : 'unasked'] as const);
export type Step = 'start' | 'ask' | 'chief' | Trial;
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/i.test(text)) return 'done';
    if (/I can start this quest/i.test(text)) return 'start';
    if (!/council members/i.test(text)) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    const all = trials(text);
    if (all.some(([, s]) => s === 'unasked')) return 'ask';
    return all.find(([, s]) => s === 'going')?.[0] ?? 'chief';
}
const RIDDLES: [RegExp, string][] = [[/first is in mage|most powerful/i, 'MIND'], [/first is in tar\b|wears more rings/i, 'TREE'], [/first is in the well|stolen from you/i, 'LIFE'], [/first is in fish|as long as it has food/i, 'FIRE'], [/first is in water|crushes mountains/i, 'TIME'], [/first is in wizard|make bread/i, 'WIND']];
export const riddle = (text: string) => { const r = RIDDLES.find(([re]) => re.test(text)); if (!r) throw new Error(`a new riddle: ${text.slice(-300)}`); return r[1]; };

/** Closes in on the hidden Draugen: the box it can be in, cut down by each "guides you north-west". */
export type Box = { x: [number, number]; z: [number, number] };
export const FOREST: Box = { x: [2636, 2740], z: [3552, 3732] };
export function hunt(box: Box, at: { x: number; z: number }, said: string): Box {
    const cut = ([lo, hi]: [number, number], v: number, less: boolean, more: boolean): [number, number] => less ? [lo, Math.min(hi, v - 1)] : more ? [Math.max(lo, v + 1), hi] : [v, v];
    const b: Box = { x: cut(box.x, at.x, /west/.test(said), /east/.test(said)), z: cut(box.z, at.z, /south/.test(said), /north/.test(said)) };
    return b.x[0] > b.x[1] || b.z[0] > b.z[1] ? FOREST : b;   // it moved elsewhere
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot, h } = q;
    const go = (p: keyof typeof AT, d = 2) => q.go({ x: AT[p][1], z: AT[p][2] }, p, d);
    const FREMENNIK = /becoming a Fremennik/i, YES = /^Yes/i, MERCHANT = /Merchant's trial/i;
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const chat = async (who: Who, answers: RegExp[]) => { await go(who, who === 'clothes' ? 1 : 4); return q.talk(NPC[who], who, answers); };
    const bank = async (items: [number, number][], maybe: (number | [number, number])[] = []) => {
        if (!q.near({ x: 2726, z: 3491 }, 60)) { if (held(ID.law)) await q.tele('camelot'); else await go('bank', 3); }
        await q.pack({ x: 2726, z: 3491 }, items, maybe);
    };
    const RUNES: [number, number][] = [[ID.law, 2], [ID.air, 10]];
    /** Bits of this quest that a run cut short may have left in the bank. */
    const BITS = [ID.rock, ID.fleece, ID.wool, ID.branch, ID.unstrung, ID.strung, ID.enchanted, ID.talisman, ID.draugen, ID.lowKeg, ID.cracker, ID.promise, ...TRADES.map(t => t[1])];
    const KIT = async () => {
        if (held(ID.knife) && held(ID.tinder) && held(ID.axe) && held(ID.coins)) return;
        if (me().worldX > 3400 || me().worldZ > 4000) await q.tele('camelot');   // the Haunted Mine leaves him below ground in Morytania
        await go('bank', 3); await q.dress();
        await bank([[ID.coins, 6000], [ID.tinder, 1], [ID.axe, 1], ...RUNES, [SHARK, 6]], [ID.knife, ID.beer, ID.rawShark, ID.potato, ID.onion, ID.cabbage, ...BITS]);
        if (!held(ID.knife)) await q.pickUp(ID.knife, { x: AT.knife[1], z: AT.knife[2] }, 'the knife');
    };
    async function crops() {
        for (const [id, loc] of [[ID.cabbage, LOC.cabbage], [ID.potato, LOC.potato], [ID.onion, LOC.onion]] as const) if (!held(id)) { await go('field', 0); await q.use(loc, 'the vegetables', () => held(id), [], undefined, 2); }
    }

    async function merchant() {
        await KIT();
        let i = TRADES.findIndex(([, gives]) => held(gives));   // already on the way back with something
        if (i < 0) {
            if (!held(ID.promise)) {
                for (const [who] of TRADES) await chat(who, [MERCHANT]);
                if (count(ID.coins) < 5000) throw new Error('5000 coins are needed for Askeladden');
                await chat('askeladden', [MERCHANT, YES]);
                if (!held(ID.promise)) throw new Error(`no promise from Askeladden: ${q.last()}`);
            }
            i = TRADES.length;
        }
        while (--i >= 0) {
            const [who, gives] = TRADES[i]!; await chat(who, [MERCHANT]);
            if (!held(gives)) throw new Error(`${who} would not trade: ${q.last()}`);
        }
        await chat('sigmund', []);
    }
    async function maze() {
        const inside = () => me().worldZ > 9900;
        if (!inside()) { await go('swensen', 4); await go('mazeIn'); await q.use(LOC.mazeIn, 'the maze ladder', inside); }
        const path = (x: number, z: number) => { const e = findLongPath(0, me().worldX, me().worldZ, x, z, 9000).at(-1) ?? { x: me().worldX, z: me().worldZ }; return Math.abs(e.x - x) + Math.abs(e.z - z) <= 3; };
        await initPathfinding();
        for (const [id, [x, z], [X, Z]] of MAZE) {
            if (!path(x, z)) continue;   // a run cut short starts further in
            await q.go({ x, z }, `portal ${id}`, 2); await q.use(id, `portal ${id}`, () => q.near({ x: X, z: Z }, 5) && !q.near({ x, z }, 1));
        }
        await q.go({ x: 2665, z: 10037 }, 'the way out', 2); await q.use(LOC.mazeOut, 'the way out', () => !inside());
        await sdk.waitForTicks(3); await h.chat();
    }
    async function draugen() {
        if (!held(ID.draugen)) {
            await KIT(); if (!held(ID.talisman)) await chat('sigli', [FREMENNIK, YES]);
            const got = () => held(ID.draugen), up = () => sdk.getNearbyNpcs().some(n => n.id === NPC.draugen);
            let box = FOREST;
            await initPathfinding();
            for (let i = 0; i < 60 && !got() && !up(); i++) {
                const t = sdk.getState()!.tick; await sdk.sendUseItem(slot(ID.talisman)!.slot, 1); await sdk.waitForTicks(3);
                const said = sdk.getState()!.gameMessages.filter(m => m.tick >= t && /talisman guides|moved elsewhere|Beware/i.test(m.text)).map(m => m.text).join(' ');
                if (/Beware/i.test(said)) break;
                if (/elsewhere/i.test(said)) box = FOREST;
                box = hunt(box, { x: me().worldX, z: me().worldZ }, said.replace(/.*guides you/i, ''));
                const goal = { x: Math.round((box.x[0] + box.x[1]) / 2), z: Math.round((box.z[0] + box.z[1]) / 2) };
                const end = findLongPath(0, me().worldX, me().worldZ, goal.x, goal.z, 20_000).at(-1);
                console.log(`draugen: ${said.slice(-40)} -> ${goal.x},${goal.z}`);
                if (end) await bot.walkTo(end.x, end.z, 1); else await sdk.waitForTicks(5);
                await q.eat();
            }
            await q.fight(NPC.draugen, 'the Draugen', got);
        }
        await chat('sigli', [FREMENNIK]);
    }

    /** A lyre from the singing tree and the troll's golden fleece. */
    async function fleece() {
        if ([ID.fleece, ID.wool, ID.strung, ID.enchanted].some(held)) return;
        await chat('lalli', [/other human/i]); if (held(ID.fleece)) return;
        if (!held(ID.rock)) await chat('askeladden', [FREMENNIK]);
        await crops(); await chat('lalli', []); await go('cauldron');
        for (const id of [ID.rock, ID.cabbage, ID.potato, ID.onion]) if (held(id)) await q.use(LOC.cauldron, 'the cauldron', () => !held(id), [], id);
        await chat('lalli', []);
        if (!held(ID.fleece)) throw new Error(`no golden fleece: ${q.last()}`);
    }
    async function lyre() {
        await KIT(); await fleece();
        if ([ID.strung, ID.enchanted].some(held)) return;
        if (!held(ID.unstrung)) {
            if (!held(ID.branch)) { await go('tree'); await q.use(LOC.tree, 'the singing tree', () => held(ID.branch)); }
            await q.mix(ID.knife, ID.branch, ID.unstrung);
        }
    }
    /** Seers' Village and Catherby in one trip: golden strings, a shark for the lake spirit, and drink for the reveller. */
    async function errands() {
        if (held(ID.fleece)) {
            if (!q.near({ x: 2726, z: 3491 }, 60)) await q.tele('camelot');
            await q.go({ x: 2714, z: 3472 }, 'the spinning house', 1); await q.use(LOC.wheelUp, 'the ladder', () => me().level === 1);
            await q.go({ x: 2711, z: 3472 }, 'the wheel', 1); await q.use(LOC.wheel, 'the wheel', () => held(ID.wool), [], ID.fleece);
            await q.go({ x: 2714, z: 3471 }, 'the ladder', 2); await q.use(1746, 'the ladder', () => me().level === 0);
        }
        if (held(ID.wool)) await q.mix(ID.wool, ID.unstrung, ID.strung);
    }
    async function rawShark() {
        if (held(ID.rawShark)) return;
        await q.buy(ID.harpoon, 1, { x: AT.harry[1], z: AT.harry[2] }, /harry/i, /^harpoon$/i); await go('fish', 4);
        for (let i = 0; i < 200 && !held(ID.rawShark); i++) {
            for (const f of sdk.getInventory().filter(f => /^raw (bass|cod|mackerel|tuna|swordfish)$/i.test(f.name))) await sdk.sendDropItem(f.slot);
            const spot = sdk.getNearbyNpcs().filter(n => n.options.some(o => /^net$/i.test(o)) && n.options.some(o => /^harpoon$/i.test(o))).sort((a, b) => a.distance - b.distance)[0];
            if (spot && me().animId === -1) await bot.interactNpc(spot, 'harpoon');
            await sdk.waitForCondition(() => held(ID.rawShark), 6_000).catch(() => {});
        }
        if (!held(ID.rawShark)) throw new Error('no shark would bite');
    }
    async function bard() {
        if (!held(ID.enchanted)) {
            await lyre(); await errands(); await rawShark(); await drink();   // the reveller's things come from the same village
            await go('altar'); await q.use(LOC.altar, "the lake spirit's altar", () => held(ID.enchanted), [], ID.rawShark);
        }
        const stage = () => me().worldX >= 2655 && me().worldX <= 2662 && me().worldZ >= 3682 && me().worldZ <= 3685;
        if (!stage()) { await go('stageDoor', 1); await q.use(LOC.backstage, 'the stage door', () => me().worldX < 2667, [/Elvarg/i]); await q.go({ x: 2659, z: 3683 }, 'the stage', 1); }
        await sdk.sendUseItem(slot(ID.enchanted)!.slot, 1);
        await sdk.waitForCondition(() => !held(ID.enchanted), 40_000).catch(() => {}); await h.chat();
        if (held(ID.enchanted)) throw new Error(`the song did not count: ${q.last()}`);
    }
    async function drink() {
        if (!held(ID.beer) && !held(ID.cracker)) { await go('barman', 4); await q.talk(NPC.barman, 'the barman', [/beer please/i, /don't really want/i]); }
        if (!held(ID.lowKeg)) { await chat('salesman', [/Fremennik Trials/i, YES]); if (!held(ID.lowKeg)) await chat('salesman', [/Fremennik Trials/i, YES]); }
        if (!held(ID.lowKeg)) throw new Error(`no weak beer: ${q.last()}`);
    }
    async function reveller() {
        await KIT(); if (!held(ID.lowKeg)) await drink();
        if (!held(ID.cracker)) {
            const beer = slot(ID.beer), at = () => sdk.getNearbyNpcs().find(n => n.id === NPC.workman);
            await go('workman', 4); if (!beer || !at()) throw new Error('no beer, or no workman');
            await q.useOn(beer.slot, at()!); await q.listen(() => held(ID.cracker)); await h.chat();
            if (!held(ID.cracker)) throw new Error(`the workman gives nothing: ${q.last()}`);
        }
        if (!held(ID.keg)) await q.pickUp(ID.keg, { x: AT.keg[1], z: AT.keg[2] }, 'the keg');
        await go('pipe', 1); await q.mix(ID.tinder, ID.cracker, ID.lit); await q.use(LOC.pipe, 'the pipe', () => !held(ID.lit), [], ID.lit);
        await go('keg'); await sdk.sendUseItemOnItem(slot(ID.lowKeg)!.slot, slot(ID.keg)!.slot); await q.listen(() => !held(ID.lowKeg)); await h.chat();
        if (held(ID.lowKeg)) throw new Error(`the kegs were not swapped: ${q.last()}`);
        await chat('reveller', [FREMENNIK, YES]); await sdk.waitForCondition(() => !held(ID.keg), 20_000).catch(() => {}); await sdk.waitForTicks(8);
    }
    /** Bare hands only: no gear, runes or arrows may go down. Losing to him the fourth time is how it is won. */
    async function warrior() {
        const below = () => me().worldZ > 9900;
        if (!below()) {
            if (sdk.getEquipment().length || sdk.getInventory().some(i => i.id !== SHARK) || count(SHARK) < 10) { await bank([]); await q.strip(); await bot.closeBank(); await bank([[SHARK, 20]]); }
            await go('warrior'); await q.use(LOC.down, "Koschei's ladder", below, [], undefined, 2);
        }
        const foe = () => sdk.getNearbyNpcs().find(n => KOSCHEI.includes(n.id) && n.hp !== 0);
        for (let i = 0; i < 300 && below() && !h.has(/fremennik blade/i); i++) {
            const n = foe();
            if (n?.id !== KOSCHEI[3]) await q.eat(50);
            if (n && !me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => !below(), 3_000).catch(() => {});
        }
        await sdk.waitForTicks(8); await h.chat();
        if (below()) await q.use(LOC.up, 'the ladder up', () => !below());
        if (me().level === 1) await q.use(LOC.upstairs, 'the ladder down', () => me().level === 0);
    }

    /** The seer's house, with nothing on him. Everything for the puzzle is inside. */
    async function seer() {
        const inside = () => me().worldX >= 2628 && me().worldX <= 2639 && me().worldZ >= 3659 && me().worldZ <= 3666, upstairs = () => me().level === 2;
        const any = (ids: readonly number[]) => ids.find(held);
        const find = async (loc: number, what: string, id: number, op = 1) => { if (!held(id)) await q.use(loc, what, () => held(id), [], undefined, op); };
        const open = async (shut: number, opened: number, what: string) => { if (!(await sdk.scanNearbyLocs(12)).some(l => l.id === opened)) await q.use(shut, what, () => sdk.getNearbyLocs().some(l => l.id === opened)); };
        if (!inside()) {
            if (sdk.getInventory().length || sdk.getEquipment().length) { await chat('peer', [FREMENNIK, YES]); await sdk.waitForTicks(2); }
            if (sdk.getInventory().length || sdk.getEquipment().length) throw new Error(`the seer did not bank it all: ${q.last()}`);
            await go('seerDoor', 1);
            const lock = () => sdk.getState()!.interface?.isOpen; let said = '';
            await sdk.sendInteractLoc(2631, 3667, HOUSE.door, 1);
            for (let i = 0; i < 6 && !lock() && !inside(); i++) { await sdk.waitForCondition(s => s.dialog.isOpen || !!lock() || inside(), 5_000).catch(() => {}); if (!lock()) said += await h.chat([/read the riddle/i]); }
            if (lock()) {
                const word = riddle(said); console.log(`the riddle: ${word}`);
                for (let i = 0; i < 4; i++) for (let n = word.charCodeAt(i) - 65; n > 0; n--) { await sdk.sendClickComponent(10100 + 2 * i); await sdk.waitForTicks(1); }
                await sdk.sendClickComponent(10109); await sdk.waitForTicks(3);
            }
            await q.use(HOUSE.door, "the seer's door", inside);
        }
        const [B0, B4, B5] = [IT.bucket[0], IT.bucket[4], IT.bucket[5]], [J0, , , J3] = IT.jug;
        const pour = async (from: number, to: number, made: number) => { await sdk.sendUseItemOnItem(slot(from)!.slot, slot(to)!.slot); await sdk.waitForCondition(() => held(made), 5_000).catch(() => {}); if (!held(made)) throw new Error(`pouring ${from} into ${to}: ${q.last()}`); };
        const fill = (id: number, full: number) => q.use(HOUSE.tap, 'the tap', () => held(full), [], id), empty = (id: number, none: number) => q.use(HOUSE.drain, 'the drain', () => held(none), [], id);
        if (!upstairs() && !held(IT.key)) await q.use(HOUSE.up, 'the ladder up', upstairs);
        if (upstairs() && !held(IT.key)) {
            if (!held(IT.ice)) {
                if (!held(IT.vaseLid)) {
                    if (![IT.vase, IT.vaseWater].some(held)) {   // four parts of water open the scales
                        await open(HOUSE.cupboard, HOUSE.cupboardOpen, 'the cupboard'); if (!any(IT.bucket)) await find(HOUSE.cupboardOpen, 'the cupboard', B0, 2);
                        await open(HOUSE.chest, HOUSE.chestOpen, 'the chest'); if (!any(IT.jug)) await find(HOUSE.chestOpen, 'the chest', J0, 2);
                        if (!held(B4)) {
                            if (!held(B0)) await empty(any(IT.bucket)!, B0); if (!held(J0)) await empty(any(IT.jug)!, J0);
                            await fill(J0, J3); await pour(J3, B0, IT.bucket[3]); await fill(J0, J3); await pour(J3, IT.bucket[3], B5);
                            await empty(B5, B0); await pour(IT.jug[1], B0, IT.bucket[1]); await fill(J0, J3); await pour(J3, IT.bucket[1], B4);
                        }
                        await q.use(HOUSE.scales, 'the scales', () => held(IT.vase), [], B4);
                    }
                    if (!held(IT.lid)) {   // two red discs in the mural below
                        await find(HOUSE.unicorn, 'the unicorn', IT.red); await find(HOUSE.bull, 'the bull', IT.plain);
                        if (!held(IT.splat)) { await find(HOUSE.books, 'the books', IT.herring); await q.use(HOUSE.range, 'the range', () => held(IT.splat), [], IT.herring); }
                    }
                    if (held(IT.vase)) await fill(IT.vase, IT.vaseWater);
                    if (!held(IT.lid)) {
                        await below(); await q.use(HOUSE.mural, 'the mural', () => !held(IT.red), [], IT.red); await q.mix(IT.splat, IT.plain, IT.red);
                        await q.use(HOUSE.mural, 'the mural', () => held(IT.lid), [], IT.red); await q.use(4164, 'the ladder up', upstairs);
                    }
                    await q.mix(IT.lid, IT.vaseWater, IT.vaseLid);
                }
                await q.use(HOUSE.ice, 'the icy table', () => held(IT.ice), [], IT.vaseLid);
            }
            await q.use(HOUSE.range, 'the range', () => held(IT.key), [], IT.ice);
        }
        if (upstairs()) await below();
        await q.use(HOUSE.out, 'the far door', () => !inside(), [], IT.key); await sdk.waitForTicks(3); await h.chat();

        async function below() {
            await q.go({ x: 2636, z: 3664 }, 'the trapdoor', 1); await q.use(HOUSE.trapdoor, 'the east trapdoor', () => sdk.getNearbyLocs().some(l => l.id === HOUSE.trapdoorOpen && l.x === 2636));   // the west one stands open, but leads back to the first room
            await q.use(HOUSE.trapdoorOpen, 'the trapdoor', () => !upstairs());
        }
    }

    const page = () => q.journal(JOURNAL);
    await q.follow<Step>(async () => readJournal(await page()), {
        start: async () => { await KIT(); await chat('brundt', [/have any quests/i, /yes, I am interested/i, /want to become a Fremennik/i]); },
        ask: async () => { for (const [t, s] of trials(await page())) if (s === 'unasked') await chat(TRIALS[t], [FREMENNIK, YES]); },
        Navigator: maze, Merchant: merchant, Hunter: draugen, Bard: bard, Reveller: reveller, Warrior: warrior, Seer: seer,
        chief: async () => { await chat('brundt', []); await sdk.waitForTicks(8); },
    });
}, { timeout: 150 * 60_000 });
