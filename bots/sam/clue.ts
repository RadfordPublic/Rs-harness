import { readFileSync } from 'fs';
import type { NearbyNpc } from '../../sdk/types';
import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { helpers, type Pt } from '../shared/lib';
import { solve } from '../shared/puzzle';
import { updateProgress } from '../shared/progress';
import { recordTrip } from '../shared/trip';
import { AT as OGRES, ogreCity, where } from './watchtower';

// Sam's hard clue scroll, one step at a time.
//   . bots/shared/busy.sh; STEP=status bun --env-file=bots/sam/bot.env bots/sam/clue.ts
//   status  what is held and what to do next (opens the nearest bank, takes nothing)
//   tools   spade, sextant, watch and chart; all of them end up in the bank
//   drill   the Wilderness walk with the clue and the tools banked. TO=near: only past the web. TO=far: to the spot. CLUE=<id>: whose spot
//   dig     the real thing: dig, kill the wizard, dig again, back out by the lever
//   talk    a clue that wants somebody talked to, with the puzzle box he hands out (needs shared/puzzle_client.ts as the game client)
//   open    open the casket at a bank and say what the next clue is
// Whatever the step, a sam left in the Wilderness or among the ogres by a crash is only brought home and banked.
// Clues are told apart by item id, as every one is called "Clue scroll". A clue not in DIGS or TALKS needs a row (or a new kind of step) first.
// A death out there loses the clue for good, so no dragon gear or whip goes, and he turns back early.

export const SPADE = 952, SEXTANT = 2574, WATCH = 2575, CHART = 2576, TOOLS = [SPADE, SEXTANT, WATCH, CHART];
const PROFESSOR = 488, MURPHY = 463, KOJO = 223, ZAMORAK_WIZARD = 1007, SARADOMIN_WIZARD = 1264;
/** `tools`: what the dig needs besides the clue. Without a `guardian` the casket is simply there. `shield`: against the Zamorak wizard's spells, or the Saradomin wizard's poisoned dagger (he only casts then, without poison).
 *  `tele`: an ordinary spot, on foot from that teleport. Without that or a `route` it's the island behind the ogre city (the Watchtower quest, see watchtower.ts), and the way home is a teleport. */
export type Dig = Pt & { tools: number[]; guardian?: number; casket: number; shield: 'protect_from_magic' | 'protect_from_melee'; route?: Pt[]; tele?: keyof typeof TELES };
/** `rune`: what each takes besides a law and three air. */
export const TELES = {
    lumbridge: { spell: Spells.LUMBRIDGE_TELEPORT, rune: /^earth rune$/i, x: 3222, z: 3218 },
    varrock: { spell: Spells.VARROCK_TELEPORT, rune: /^fire rune$/i, x: 3213, z: 3424 },
    falador: { spell: Spells.FALADOR_TELEPORT, rune: /^water rune$/i, x: 2965, z: 3380 },
};
const pts = (...a: [number, number][]) => a.map(([x, z]) => ({ x, z }));
/** `route` starts north of the web and ends beside the spot. It keeps away from the hellhounds' spawns; one long walk wouldn't. */
export const DIGS: Record<number, Dig> = {
    3558: { x: 3285, z: 3942, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 3559, shield: 'protect_from_magic', route: pts([3158, 3952], [3187, 3945], [3212, 3944], [3245, 3930], [3284, 3920], [3277, 3928], [3277, 3939], [3285, 3942]) },
    3546: { ...OGRES.spot, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3547, shield: 'protect_from_melee' },
    2780: { x: 3085, z: 3255, tools: [SPADE], casket: 2781, shield: 'protect_from_melee', tele: 'lumbridge' },   // under the window of Aggie's house
    // Wilderness level 46, among giant spiders: nobody guards it. Round by the gate at 3224,3904, as the hellhounds are in between.
    2788: { x: 3170, z: 3885, tools: [SPADE], casket: 2789, shield: 'protect_from_melee', route: pts([3158, 3952], [3187, 3945], [3212, 3944], [3245, 3930], [3229, 3904], [3220, 3903], [3205, 3888], [3190, 3885], [3170, 3885]) },
};
export type Talk = { npc: number; who: string; at: Pt; box?: number; stronghold?: boolean };
export const TALKS: Record<number, Talk> = {
    3577: { npc: 162, who: 'a gnome trainer', at: { x: 2469, z: 3423 }, box: 3578, stronghold: true },
};
export const GNOME_GATE = { south: { x: 2461, z: 3381 }, north: { x: 2461, z: 3385 } }, inStronghold = (p: Pt) => p.x < 2505 && p.z >= 3385 && p.z < 3530;
const BOARD = 6980;   // trail_puzzle:com_2, see shared/puzzle_client.ts
export const LEVER_OUT: Pt = { x: 3154, z: 3924 }, WEB_SOUTH: Pt = { x: 3158, z: 3950 }, WEB: Pt = { x: 3158, z: 3951 };
export const LEVER_IN: Pt = { x: 2562, z: 3310 }, BANK: Pt = { x: 2655, z: 3283 }, SPADE_AT: Pt = { x: 2574, z: 3331 }, CAMELOT: Pt = { x: 2757, z: 3478 };
export const AT_PROFESSOR: Pt = { x: 2438, z: 3185 }, AT_MURPHY: Pt = { x: 2668, z: 3161 }, AT_KOJO: Pt = { x: 2569, z: 3248 };

const OURS = ['sam', 'samherb', 'samrange', 'samwood', 'test1', 'samfish'];
const GEAR = [/^rune longsword$/i, /^adamant full helm$/i, /^adamant platebody$/i, /^adamant kiteshield$/i, /^steel platelegs$/i, /^amulet of strength$/i];
const FOOD = /^shark$/i, POT = /^prayer potion\(\d\)$/i, ANTI = /^(super)?antipoison\(\d\)$/i, STR = /^super strength\(\d\)$/i;
const EAT_AT = 60, SIP_AT = 30, MIN_FOOD = 4;

// ---- Decisions, without a bot (clue.test.ts) ----
type Item = { id: number; name: string; count?: number };
const CONTENT = `${import.meta.dir}/../../server/content`, OBJ = readFileSync(`${CONTENT}/pack/obj.pack`, 'latin1');
const CASKETS = new Set([...OBJ.matchAll(/^(\d+)=trail_.*casket\r?$/gm)].map(m => +m[1]!));   // fishing nets bring up a "Casket" too
export const isClue = (i: Item) => /^clue scroll$/i.test(i.name), isCasket = (i: Item) => CASKETS.has(i.id);
/** Deserted Keep, between the lever and the web. Everything else up there is on the web's far side, also where it's further south. */
export const inKeep = (p: Pt) => p.x >= 3148 && p.x <= 3165 && p.z >= 3917 && p.z <= 3950;

/** `have`: everything carried and banked. */
export function nextStep(have: Item[]): 'open' | 'tools' | 'dig' | 'talk' | 'unknown clue' | 'no clue' {
    if (have.some(isCasket)) return 'open';
    const clue = have.find(isClue);
    if (!clue) return 'no clue';
    if (TALKS[clue.id]) return 'talk';
    const dig = DIGS[clue.id];
    if (!dig) return 'unknown clue';
    return dig.tools.every(t => have.some(i => i.id === t)) ? 'dig' : 'tools';
}

/** Why he must not set out, or null. */
export function notReady(worn: Item[], pack: Item[], drill: boolean): string | null {
    const all = [...worn, ...pack], dear = all.find(i => /dragon|abyssal/i.test(i.name));
    if (dear) return `${dear.name} must stay in the bank`;
    if (!worn.some(i => GEAR[0]!.test(i.name))) return 'no sword in hand for the web';
    const food = pack.filter(i => FOOD.test(i.name)).length;
    if (food < 10) return `only ${food} sharks`;
    if (!pack.some(i => POT.test(i.name))) return 'no prayer potion';
    if (drill) { const i = all.find(i => isClue(i) || isCasket(i) || TOOLS.includes(i.id)); return i ? `${i.name} must stay in the bank for a drill` : null; }
    if (all.some(isCasket)) return 'open the casket first';
    const dig = DIGS[pack.find(i => DIGS[i.id])?.id ?? 0];
    if (!dig) return 'no clue packed';
    const n = (re: RegExp) => pack.filter(i => re.test(i.name)).reduce((n, i) => n + (i.count ?? 1), 0);
    if (!dig.route && (n(/^law rune$/i) < 1 || n(/^air rune$/i) < 5)) return 'no runes to teleport home';
    if (dig.tele && !pack.some(i => TELES[dig.tele!].rune.test(i.name))) return `no rune for the ${dig.tele} teleport`;
    if (dig.tele) return missingTools(dig, pack);
    if (!dig.route && n(/^coins$/i) < 20) return 'no 20 coins for the ogre at the bridge';
    if (!dig.route && !pack.some(i => ANTI.test(i.name))) return 'no antipoison';
    return missingTools(dig, pack);
}
function missingTools(dig: Dig, pack: Item[]) {
    const missing = dig.tools.filter(t => !pack.some(i => i.id === t));
    return missing.length ? `tools missing: ${missing.join(', ')}` : null;
}

/** The way back to the web from wherever he is: from the nearest point of the route, never straight across the hellhounds. */
export function wayBack(at: Pt, route: Pt[]): Pt[] {
    const off = (p: Pt) => Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z));
    const i = route.reduce((best, p, i) => off(p) <= off(route[best]!) ? i : best, 0);
    return route.slice(0, i + 1).reverse();
}

/** The route he must have been on, going by where he is. */
export function routeFrom(at: Pt): Pt[] {
    const off = (r: Pt[]) => Math.min(...r.map(p => Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z))));
    return Object.values(DIGS).flatMap(d => d.route ? [d.route] : []).sort((a, b) => off(a) - off(b))[0]!;
}

// ---- The bot ----
const main = () => runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), STEP = process.env.STEP ?? 'status';
    const me = () => sdk.getState()!.player!, here = (): Pt => ({ x: me().worldX, z: me().worldZ });
    const tiles = (a: Pt, b: Pt) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)), near = (t: Pt, d: number) => me().level === 0 && tiles(here(), t) <= d;
    const life = me().lifeId, dead = () => me().isDead || me().lifeId !== life;
    const deep = () => here().z >= 3600 && here().z < 4000, ogres = () => ['city', 'ledge', 'island'].includes(where(here()));
    const pack = () => sdk.getInventory(), held = (id: number) => pack().find(i => i.id === id);
    const prayer = () => sdk.getSkill('Prayer')!.level;
    const log = (change: (p: { opened: number[]; rewards: Record<string, number>[] }) => void) => updateProgress(`${import.meta.dir}/clue_progress.json`, { opened: [], rewards: [] }, change);

    // ---- Staying alive ----
    let praying = false, shield: Dig['shield'] = 'protect_from_magic', tending: Promise<void> | null = null, leaving = false;
    const poisoned = () => sdk.getState()!.gameMessages.filter(m => m.type === 0 && /you have been poisoned/i.test(m.text)).reduce((t, m) => Math.max(t, m.tick), 0);
    let cured = poisoned();
    async function drink(re: RegExp) {
        const pot = pack().filter(i => re.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0], opt = pot?.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (!pot || !opt) return false;
        await sdk.sendUseItem(pot.slot, opt.opIndex);
        return sdk.waitForCondition(() => pack().find(i => i.slot === pot.slot)?.id !== pot.id, 2_400).then(() => true, () => false);
    }
    /** Never two at once: a call made during another waits for it, then looks again. */
    async function tend() {
        while (tending) await tending.catch(() => {});
        tending = care();
        try { await tending; } finally { tending = null; }
    }
    async function care() {
        if (dead()) return;
        if (me().hp <= EAT_AT && h.has(FOOD)) { const hp = me().hp; await bot.eatFood(FOOD); console.log(`ate at ${hp}, ${h.count(FOOD)} left`); }
        if (praying && prayer() < SIP_AT) await drink(POT);
        if (praying && prayer() > 0) for (const p of [shield, 'protect_items'] as const) if (!sdk.isPrayerActive(p)) await bot.activatePrayer(p);
        const t = poisoned();
        if (t > cured && await drink(ANTI)) cured = t;
    }
    /** Throws when it's time to turn back. */
    function check() {
        if (dead()) throw new Error('died');
        if (leaving || !deep() && !ogres()) return;
        const other = sdk.getNearbyPlayers().find(p => !OURS.includes(p.name.toLowerCase()));
        if (other) throw new Error(`another player is here: ${other.name}`);
        if (h.count(FOOD) <= MIN_FOOD) throw new Error('food low');
    }

    // ---- Getting about ----
    async function go(t: Pt, label: string, d = 2) {
        const timer = setInterval(() => { if (!tending) void tend().catch(() => {}); }, 800);
        try { for (let i = 0; i < 12 && !near(t, d); i++) { check(); await h.walk(t, label, Math.max(0, d - 1)); } }
        finally { clearInterval(timer); await tending?.catch(() => {}); }   // a shark half eaten would cut off a dig or a slash
        check();
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    async function lever(to: () => boolean) {
        for (let i = 0; i < 6 && !to() && !dead(); i++) {
            await tend();
            const l = (await sdk.scanNearbyLocs(6)).find(l => /^lever$/i.test(l.name) && l.optionsWithIndex.some(o => /pull/i.test(o.text)));
            if (l) await bot.interactLoc(l, /pull/i);
            await sdk.waitForCondition(s => to() || s.dialog.isOpen, 5_000).catch(() => {});
            if (!to()) await h.chat([/yes i'm brave/i]);
            await sdk.waitForCondition(to, 6_000).catch(() => {});
        }
        if (dead()) throw new Error('died');
        if (!to()) { await h.scan('no lever'); throw new Error(`stuck: the lever at ${h.pos()}`); }
        await sdk.waitForTicks(2);
        console.log(`lever: ${h.pos()}`);
    }
    /** Each cut works half the time, and the web is back after 100 ticks. The path map has it as a wall, so the step through is a plain click. */
    async function web(north: boolean) {
        const through = () => !tiles(here(), WEB) ? false : inKeep(here()) !== north, to = { x: WEB.x, z: WEB.z + (north ? 1 : -1) };
        for (let i = 0; i < 40 && !through(); i++) {
            await tend(); check();
            const w = (await sdk.scanNearbyLocs(6)).find(l => l.x === WEB.x && l.z === WEB.z && l.optionsWithIndex.some(o => /slash/i.test(o.text)));
            if (w) { await bot.interactLoc(w, /slash/i); await sdk.waitForTicks(2); }
            else { await sdk.sendWalk(to.x, to.z); await sdk.waitForCondition(through, 3_000).catch(() => {}); }
        }
        if (!through()) { await h.scan('web'); throw new Error(`stuck: the web at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        console.log(`through the web: ${h.pos()}`);
    }
    const city = ogreCity(bot, sdk, go);
    async function out(route?: Pt[]) {
        leaving = true;
        if (!route) { await tend(); await city.teleport(); praying = false; await bot.deactivateAllPrayers(); return; }
        if (!inKeep(here())) { for (const p of wayBack(here(), route)) await go(p, 'the way back'); await web(false); }
        await go(LEVER_OUT, 'the lever');
        await lever(() => !deep());
        praying = false;
        await bot.deactivateAllPrayers();
    }

    // ---- The bank ----
    async function openBank() {
        let r = await bot.openBank();
        if (r.reason === 'no_bank_found' && tiles(here(), BANK) < 350) { if (inStronghold(here())) await gnomeGate(false); await go(BANK, 'Ardougne bank', 4); r = await bot.openBank(); }   // a step that broke off left him in the country
        if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
    }
    async function depositAll() {
        for (const id of new Set(pack().map(i => i.id))) await bot.depositItem(pack().find(i => i.id === id)!, -1);
        if (pack().length) throw new Error(`could not bank ${pack().map(i => i.name).join(', ')}`);
    }
    async function take(re: RegExp, n: number) {   // fullest potions first
        for (const it of sdk.getBankItems().filter(i => re.test(i.name)).sort((a, b) => b.name.localeCompare(a.name))) {
            const need = n - h.count(re);
            if (need > 0) await bot.withdrawItem(it, Math.min(need, it.count));
        }
        if (h.count(re) < n) throw new Error(`only ${h.count(re)} of ${n} ${re}`);
    }
    async function takeId(id: number) {
        const it = sdk.getBankItems().find(i => i.id === id);
        if (!it || !(await bot.withdrawItem(it, 1)).success) throw new Error(`item ${id} is not in the bank`);
    }
    /** From an open bank. Ardougne and the Observatory are a walk from there. */
    async function toCamelot() {
        const far = () => tiles(here(), CAMELOT) > 350;
        if (far()) { await take(/^law rune$/i, 1); await take(/^air rune$/i, 5); }
        await bot.closeBank();
        for (let i = 0; i < 5 && far(); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(() => near(CAMELOT, 15), 6_000).catch(() => {}); }
        if (far()) throw new Error(`the Camelot teleport failed: ${h.messages().slice(-2).join(' ')}`);   // no crossing the map on foot with the clue
    }
    const everything = (): Item[] => [...pack(), ...sdk.getBankItems()];

    // ---- Steps ----
    async function talkTo(id: number, at: Pt, label: string) {
        await go(at, label, 3);
        await sdk.waitForCondition(() => sdk.getNearbyNpcs().some(n => n.id === id), 20_000).catch(() => {});
        for (let i = 0; i < 5 && !sdk.getState()!.dialog.isOpen; i++) {
            const n = sdk.getNearbyNpcs().find(n => n.id === id);
            if (!n) { await h.scan(`no ${label}`); throw new Error(`${label} is not there`); }
            if (i) await h.walk({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z }, label, 0);   // they wander behind walls: onto his tile goes round by the door
            await bot.talkTo(n);
            await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).catch(() => {});
        }
        console.log(`${label}:${(await h.chat([/treasure trails/i, /lost my navigation chart/i])).slice(0, 300)}`);
    }
    /** The Stronghold's gate walks him through by itself; the path map has it as a wall. */
    async function gnomeGate(north: boolean) {
        await go(north ? GNOME_GATE.south : GNOME_GATE.north, 'the gnome gate', 1);
        for (let i = 0; i < 5 && inStronghold(here()) !== north; i++) {
            const g = (await sdk.scanNearbyLocs(8)).find(l => /^gate$/i.test(l.name) && l.optionsWithIndex.some(o => /open/i.test(o.text)));
            if (g) await sdk.sendInteractLoc(g.x, g.z, g.id, g.optionsWithIndex.find(o => /open/i.test(o.text))!.opIndex);
            await sdk.waitForCondition(() => inStronghold(here()) === north, 8_000).catch(() => {});
        }
        if (inStronghold(here()) !== north) { await h.scan('gate'); throw new Error(`stuck: the gnome gate at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        await sdk.waitForTicks(2);
        console.log(`through the gnome gate: ${h.pos()}`);
    }
    /** Undefined without the puzzle client, null while the box is shut. */
    const puzzle = () => (sdk.getState() as unknown as { puzzle?: number[] | null }).puzzle, ready = () => new Set(puzzle()).size === 25;
    /** No bot.* calls while it's open: they shut the window. The board stays as it was, unless he logs out. */
    async function solveBox(box: number) {
        const t0 = Date.now();
        for (let i = 0, sent = 0; i < 12; i++) {
            if (!ready()) { await sdk.sendUseItem(held(box)!.slot, 1); await sdk.waitForCondition(ready, 5_000).catch(() => {}); continue; }
            const moves = solve(puzzle()!);
            if (!moves.length) { console.log(`puzzle solved: ${sent} moves in ${Math.round((Date.now() - t0) / 1000)}s`); await bot.closeInterface(); return; }
            console.log(`puzzle: ${moves.length} moves to go`);
            for (const slot of moves) {
                await sdk.sendUseItem(slot, 5, BOARD); sent++;
                if (!await sdk.waitForCondition(() => puzzle()?.[slot] === -1, 2_000).then(() => true, () => false)) break;   // look again and solve from there
            }
        }
        throw new Error('the puzzle box would not solve');
    }
    async function talk() {
        await openBank();
        const clue = everything().find(i => TALKS[i.id]);
        if (!clue) throw new Error('no clue that wants a talk');
        const t = TALKS[clue.id]!;
        if (t.box && puzzle() === undefined) throw new Error('this one hands out a puzzle box: start shared/puzzle_client.ts as the game client first');
        await depositAll();
        await takeId(clue.id);
        if (t.box && sdk.getBankItems().some(i => i.id === t.box)) await takeId(t.box);
        await take(FOOD, 5);
        await toCamelot();
        if (t.stronghold && !inStronghold(here())) await gnomeGate(true);
        let before = counts();
        if (!t.box || !held(t.box)) await talkTo(t.npc, t.at, t.who);
        if (t.box && held(clue.id)) {
            if (!held(t.box)) throw new Error(`no puzzle box from ${t.who}: ${h.messages().slice(-2).join(' ')}`);
            await solveBox(t.box);
            before = counts();
            await talkTo(t.npc, t.at, t.who);
        }
        if (held(clue.id)) throw new Error(`${t.who} did not take the clue`);
        await settle(clue.id, before);
        if (inStronghold(here())) await gnomeGate(false);
        await go(BANK, 'Ardougne bank', 4);
        await openBank(); await depositAll(); await bot.closeBank();
        console.log('done: talked');
    }
    async function tools() {
        await openBank();
        const clue = everything().find(i => isClue(i) && DIGS[i.id]);
        if (!clue) throw new Error('no coordinate clue that this script knows');
        await depositAll();
        await takeId(clue.id);   // all three only answer while it is carried
        for (const t of TOOLS) if (sdk.getBankItems().some(i => i.id === t)) await takeId(t);
        await take(FOOD, 5);
        await toCamelot();
        const get = async (id: number, what: string, how: () => Promise<void>) => {
            if (held(id)) return;
            await how();
            if (!held(id)) throw new Error(`no ${what}: ${h.messages().slice(-2).join(' ')}`);
            console.log(`got the ${what}`);
        };
        await get(SPADE, 'spade', async () => {
            await go(SPADE_AT, 'the spade', 0);   // it lies inside a house: any nearer spot can be across the wall
            await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === SPADE), 90_000).catch(() => {});
            const g = sdk.getGroundItems().find(g => g.id === SPADE);
            if (g) await bot.pickupItem(g);
        });
        // The order matters: each only helps once the one before has.
        await get(SEXTANT, 'sextant', async () => { await talkTo(PROFESSOR, AT_PROFESSOR, 'the professor'); await talkTo(MURPHY, AT_MURPHY, 'Murphy'); });
        await get(WATCH, 'watch', () => talkTo(KOJO, AT_KOJO, 'Brother Kojo'));
        await get(CHART, 'chart', () => talkTo(PROFESSOR, AT_PROFESSOR, 'the professor'));
        await go(BANK, 'Ardougne bank', 4);
        await openBank(); await depositAll(); await bot.closeBank();
        console.log('done: spade, sextant, watch and chart are banked with the clue');
    }

    async function prepare(clue: number | null) {
        const lever = clue === null || !!DIGS[clue]!.route;
        await openBank(); await depositAll();
        if (lever) { await toCamelot(); await go(BANK, 'Ardougne bank', 4); }
        for (const e of [...sdk.getEquipment()]) if (!GEAR.some(re => re.test(e.name))) await bot.unequipItem(e);
        await openBank(); await depositAll();
        const wear = GEAR.filter(re => !sdk.getEquipment().some(e => re.test(e.name)));
        for (const re of wear) await take(re, 1);
        await bot.closeBank();
        for (const re of wear) await bot.equipItem(re);
        await openBank(); await depositAll();
        if (me().hp < me().maxHp - 19) { const n = Math.floor((me().maxHp - me().hp) / 20); await take(FOOD, n); await bot.closeBank(); for (let i = 0; i < n; i++) await bot.eatFood(FOOD); await openBank(); }
        if (clue !== null) for (const id of [clue, ...DIGS[clue]!.tools]) await takeId(id);
        const tele = clue !== null && DIGS[clue]!.tele;
        if (!lever) { await take(/^law rune$/i, 2); await take(/^air rune$/i, 10); if (tele) await take(TELES[tele].rune, 1); else await take(/^coins$/i, 100); }
        await take(POT, lever ? 2 : 3); await take(ANTI, lever ? 1 : 2); await take(STR, 1); await take(FOOD, 12);
        await bot.closeBank();
        const why = notReady(sdk.getEquipment(), pack(), clue === null);
        if (why) throw new Error(why);
        console.log(`packed: ${pack().map(i => i.name).join(', ')} | worn ${sdk.getEquipment().map(e => e.name).join(', ')}`);
    }

    async function kill(w: NearbyNpc, id: number) {
        const t0 = Date.now(), find = () => sdk.getNearbyNpcs().find(n => n.id === id && n.index === w.index);
        let sent = 0, low = w.hp ?? 999;
        console.log(`${w.name} (level ${w.combatLevel}) at ${w.x},${w.z}`);
        if (sdk.getSkill('Strength')!.level <= sdk.getSkill('Strength')!.baseLevel) await drink(STR);
        for (let n = find(); n && n.hp !== 0; n = find()) {
            check(); await tend();
            if (Date.now() - t0 > 150_000) throw new Error('the wizard is taking too long');
            low = Math.min(low, n.hp ?? low);
            const tick = sdk.getState()!.tick;
            if (me().combat.targetIndex !== n.index && tick - sent > 2 || tick - sent > 20) { sent = tick; await sdk.sendInteractNpc(n.index, n.optionsWithIndex.find(o => /attack/i.test(o.text))?.opIndex ?? 2); }
            await sdk.waitForTicks(1);
        }
        await sdk.waitForCondition(() => !find(), 6_000).catch(() => {});
        await sdk.waitForTicks(3);   // the kill is noted a moment after he falls
        console.log(`wizard gone after ${Math.round((Date.now() - t0) / 1000)}s, last seen at ${low} hp | hp ${me().hp}, food ${h.count(FOOD)}, prayer ${prayer()}`);
    }
    async function digUp(clue: number) {
        const d = DIGS[clue]!, wizard = () => sdk.getNearbyNpcs().find(n => n.id === d.guardian && n.hp !== 0 && n.distance <= 10), shielded = () => sdk.isPrayerActive(d.shield);
        for (let i = 0; i < 5; i++) {
            check();
            praying = !d.tele; await tend();
            const w = wizard();
            if (w) { await kill(w, d.guardian!); continue; }
            await go(d, 'the spot', 1);
            await h.chat();
            while (praying && prayer() < 60 && await drink(POT)) await sdk.waitForTicks(2);
            for (let n = 0; n < 4 && praying && !shielded(); n++) { await tend(); await sdk.waitForTicks(1); }
            if (praying && !shielded()) throw new Error(`${d.shield} is not on`);   // he strikes the moment he appears
            const spade = held(SPADE)!, op = spade.optionsWithIndex.find(o => /dig/i.test(o.text))?.opIndex ?? 1;
            await sdk.sendUseItem(spade.slot, op);
            await sdk.waitForCondition(() => !!held(d.casket) || !!wizard(), 5_000).catch(() => {});
            if (held(d.casket)) { console.log('CASKET'); await h.chat(); return; }
            if (!wizard()) console.log(`dug at ${h.pos()}, nothing: ${h.messages().slice(-2).join(' ')}`);
        }
        throw new Error('no casket after five tries');
    }
    /** Out of the Wilderness, or off the ogres' island, and into the bank. `why` he's leaving goes into the error if he doesn't make it. */
    async function home(route: Pt[] | undefined, why: string) {
        const away = () => deep() || ogres() || !route && tiles(here(), CAMELOT) > 250;
        // Whatever goes wrong on the way out, keep trying: standing still out there is worse.
        for (let i = 0; i < 5 && away() && !dead(); i++) await out(route).catch(e => console.log(`way out: ${(e as Error).message}`));
        if (dead()) throw new Error(`DIED (${why})`);
        if (away()) throw new Error(`STILL OUT THERE at ${h.pos()}: run any step again to bring him home`);
        if (route) await go(BANK, 'Ardougne bank', 4); else await go(OGRES.seers, "Seers' bank", 3);
        await openBank(); await depositAll(); await bot.closeBank();
    }
    async function trip(clue: number | null, route?: Pt[]) {
        await prepare(clue);
        const rec = recordTrip(sdk, `${import.meta.dir}/clue_trips_progress.json`, FOOD);
        rec.title(clue === null ? `drill to ${route!.at(-1)!.x},${route!.at(-1)!.z}` : `clue ${clue}`);
        let why = 'there and back';
        try {
            if (clue !== null) shield = DIGS[clue]!.shield;
            if (route) { await go(LEVER_IN, 'the Ardougne lever', 1); await lever(deep); }
            try {
                check();
                if (route) {
                    await go(WEB_SOUTH, 'the web', 1); await web(true);
                    for (const p of route) await go(p, 'the route');
                } else if (clue !== null && DIGS[clue]!.tele) {
                    const t = TELES[DIGS[clue]!.tele!];
                    for (let i = 0; i < 6 && !near(t, 15); i++) { await sdk.sendClickComponent(t.spell); await sdk.waitForCondition(() => near(t, 15), 5_000).catch(() => {}); }
                    if (!near(t, 15)) throw new Error(`the teleport failed: ${h.messages().slice(-2).join(' ')}`);
                    await go(DIGS[clue]!, 'the spot', 1);
                } else { await go(OGRES.gateOut, 'the city gate', 2); praying = true; await city.toIsland(); }
                console.log(`there: ${h.pos()} hp ${me().hp} food ${h.count(FOOD)}`);
                if (clue !== null) { await digUp(clue); why = 'casket'; }
            } catch (e) { why = (e as Error).message; console.log(`turning back: ${why} | hp ${me().hp} food ${h.count(FOOD)} at ${h.pos()}`); }
            await home(route, why);
            console.log(`${why === 'casket' || why === 'there and back' ? 'done' : 'failed'}: ${why}, hp ${me().hp}`);
        } catch (e) { why = (e as Error).message; throw e; }
        finally { rec.stop(why); }
    }

    const counts = () => pack().reduce<Record<string, number>>((n, i) => { n[i.name] = (n[i.name] ?? 0) + i.count; return n; }, {});
    /** A step is handed in: notes the next clue, or takes the reward. `before`: the pack ahead of it. */
    async function settle(step: number, before: Record<string, number>) {
        await sdk.waitForCondition(s => !!s.interface?.isOpen || pack().some(isClue), 6_000).catch(() => {});
        await sdk.waitForTicks(2);
        if (!pack().some(isClue)) {
            // The reward comes only once its window is shut, and a logout before that could lose it.
            await bot.closeInterface();
            const gained = () => Object.entries(counts()).map(([n, c]) => [n, c - (before[n] ?? 0)] as const).filter(([, c]) => c > 0);
            await sdk.waitForCondition(() => gained().length > 0, 10_000).catch(() => {});
            await sdk.waitForTicks(3);
            const got = Object.fromEntries(gained());
            console.log(`REWARD: ${Object.entries(got).map(([n, c]) => `${n} x${c}`).join(', ') || 'nothing in the pack?'}`);
            for (const m of h.messages().slice(-4)) console.log(`> ${m}`);
            log(p => { p.opened.push(step); p.rewards.push(got); });
        } else { await h.chat(); log(p => { p.opened.push(step); }); }
        report(pack());
    }
    async function open() {
        await openBank();
        const casket = everything().find(isCasket);
        if (!casket) throw new Error('no casket');
        await depositAll(); await takeId(casket.id); await bot.closeBank();
        const c = held(casket.id)!;
        await sdk.sendUseItem(c.slot, c.optionsWithIndex.find(o => /open/i.test(o.text))?.opIndex ?? 1);
        await sdk.waitForCondition(() => !held(casket.id), 6_000);
        await settle(casket.id, {});
        if (pack().length) { await openBank(); await depositAll(); await bot.closeBank(); }
        console.log('done: opened');
    }
    function report(have: Item[]) {
        for (const i of have.filter(i => isClue(i) || isCasket(i))) console.log(`${i.name} ${i.id}: ${describe(i.id)}`);
        console.log(`next: ${nextStep(have)} | tools held: ${TOOLS.filter(t => have.some(i => i.id === t)).length} of ${TOOLS.length}`);
    }

    await bot.closeInterface();
    if (ogres()) { shield = 'protect_from_melee'; praying = true; await home(undefined, 'left there by an earlier run'); console.log(`failed: ${STEP} not run, but he is home from the ogres`); }
    else if (deep()) { praying = true; await home(routeFrom(here()), 'left there by an earlier run'); console.log(`failed: ${STEP} not run, but he is home from the Wilderness`); }
    else if (STEP === 'status') { await openBank(); report(everything()); await bot.closeBank(); }
    else if (STEP === 'tools') await tools();
    else if (STEP === 'drill') { const d = DIGS[+(process.env.CLUE ?? 3558)]!; shield = d.shield; await trip(null, process.env.TO === 'far' ? d.route! : d.route!.slice(0, 2)); }
    else if (STEP === 'dig') {
        await openBank();
        const have = everything(), next = nextStep(have);
        report(have);
        if (next !== 'dig') throw new Error(`not digging: ${next}`);
        const clue = have.find(isClue)!.id;
        await trip(clue, DIGS[clue]!.route);
    }
    else if (STEP === 'talk') await talk();
    else if (STEP === 'open') await open();
    else throw new Error(`no step ${STEP}`);
}, { timeout: 40 * 60_000 });

/** Name and text of a clue, from the server's own files. */
export function describe(id: number): string {
    const name = OBJ.match(new RegExp(`^${id}=(.+?)\\r?$`, 'm'))?.[1];
    const block = readFileSync(`${CONTENT}/scripts/minigames/game_trail/configs/trail_hard.obj`, 'latin1').split(/^\[/m).find(b => b.startsWith(`${name}]`)) ?? '';
    return `${name} | ${block.match(/^param=trail_desc,(.+?)\r?$/m)?.[1] ?? 'no text'} | ${block.match(/^param=trail_coord,(.+?)\r?$/m)?.[1] ?? 'no coordinates'}`;
}

if (import.meta.main) await main();
