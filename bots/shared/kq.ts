import { readFileSync } from 'fs';
import type { NearbyNpc } from '../../sdk/types';
import { isTileWalkable } from '../../sdk/pathfinding';
import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { helpers, inDesert, type Pt } from './lib';
import { morytania } from './morytania';
import { loadProgress, saveProgress, updateProgress } from './progress';

// The Kalphite Queen as a team: one process per bot, started together by kq.sh. BOT_USERNAME picks the role.
// She has two forms of 255 HP: 1158 crawls (weaker to melee), 1160 flies (weaker to arrows). Her magic hits everyone near
// her target, so everyone keeps Protect from Magic on. Her spines (0-31) splash 5 tiles, so the team spreads out.
// Draynor bank -> Ned (ropes) -> Lumbridge altar -> Shantay -> hive (level 2) -> second hole -> her chamber (level 0).
// The bots see each other through kq_<bot>_progress.json, a heartbeat each writes every second. If one leaves, dies or goes silent, all leave.
//   bash bots/shared/kq.sh              TEAM=sam,samherb,samrange KILLS=1
// Everyone leaves by Varrock Teleport (Magic 25); the ropes are the way out if that fails.
// LOOTER in TEAM fights too, and climbs back up to the hall to wait. Otherwise it waits in the hall in no gear. If someone falls it goes down when their things become visible to others, and fetches them.
//   DRILL=hall|chamber                  no fight: the first bot drops 10 coins there for LOOTER to fetch, and everyone teleports out
//   STEP=escape                         only gets this bot out of the chamber, hive or desert, and banks at Al Kharid
const TEAM = (process.env.TEAM ?? 'sam,samherb,samrange').split(',');
const KILLS = Number(process.env.KILLS ?? 1);
const LOOTER = process.env.LOOTER ?? 'test1', DRILL = process.env.DRILL ?? '';
const RANGERS = ['samrange', 'samwood'];
const EAT_AT = 65, SIP_AT = 45;   // two of her hits can total 62
const MIN_ARROWS = 80, NEXT_KILL_FOOD = 8;   // a kill takes 5 to 11 sharks, and leaving halfway leaves the arrows behind
const COINS_NEEDED = 100;         // two ropes, the toll and a pass come to 45

const DRAYNOR: Pt = { x: 3092, z: 3243 }, KHARID: Pt = { x: 3269, z: 3167 }, VARROCK: Pt = { x: 3185, z: 3436 }, NED: Pt = { x: 3099, z: 3258 }, ALTAR: Pt = { x: 3243, z: 3207 };
export const SHANTAY: Pt = { x: 3304, z: 3121 }, PASS_SOUTH: Pt = { x: 3304, z: 3114 }, HIVE_HOLE: Pt = { x: 3227, z: 3111 };
export const HIVE_ROPE: Pt = { x: 3483, z: 9510 }, HALL: Pt = { x: 3498, z: 9478 }, QUEEN_HOLE: Pt = { x: 3508, z: 9497 };   // level 2; HALL is out of reach of the poisonous guardians at the hole
export const LANDING: Pt = { x: 3508, z: 9493 }, LAIR: Pt = { x: 3482, z: 9493 };   // level 0, right below
const GUARDIANS: Pt[] = [{ x: 3495, z: 9489 }, { x: 3496, z: 9502 }];

const FOOD = /^shark$/i, POT = /^prayer potion\(\d\)$/i, ANTI = /^(super)?antipoison\(\d\)$/i, ROPE = /^rope$/i, PASS = /^shantay pass$/i, COINS = /^coins$/i, ARROWS = /^(rune|adamant) arrow$/i;
const RUNES: [RegExp, number][] = [[/^law rune$/i, 2], [/^air rune$/i, 6], [/^fire rune$/i, 2]];   // two casts
const BOOSTS = [{ re: /^super attack\(\d\)$/i, skill: 'Attack' }, { re: /^super strength\(\d\)$/i, skill: 'Strength' }];
/** Per slot, best first. The dragonfire shields stay in the bank. */
export const GEAR: Record<'melee' | 'ranged', Record<string, RegExp[]>> = {
    melee: {
        weapon: [/^abyssal whip$/i, /^dragon longsword$/i], 'rune helm': [/^rune full helm$/i, /^rune med helm$/i], body: [/^dragon chainbody$/i, /^rune platebody$/i, /^rune chainbody$/i],
        legs: [/^dragon platelegs$/i, /^rune platelegs$/i], 'rune shield': [/^rune kiteshield$/i, /^rune sq shield$/i], 'amulet of strength': [/^amulet of strength$/i],
    },
    ranged: { 'magic shortbow': [/^magic shortbow$/i], helm: [/^dragon med helm$/i, /^rune med helm$/i, /^coif$/i], body: [/^dragonhide body$/i], legs: [/^rune platelegs$/i, /^dragonhide chaps$/i], vambraces: [/^dragon vambraces$/i], arrows: [/^rune arrow$/i, /^adamant arrow$/i] },
};

// ---- Decisions, without a bot (kq.test.ts) ----

/** x, z is her south-west tile; she covers 5 x 5. `hurt`: hit in this form, so her hp is of this form and not left over from the last. */
export type Queen = { index: number; form: 1 | 2; hurt: boolean; hp: number | null; x: number; z: number };
export const isQueen = (n: { id: number }) => n.id === 1158 || n.id === 1160;   // 1159 is the empty husk

export function track(was: Queen | null, n?: Pick<NearbyNpc, 'id' | 'index' | 'hp' | 'x' | 'z' | 'tileX' | 'tileZ'>): Queen | null {
    if (!n) return was;
    const form = n.id === 1160 ? 2 : 1, old = was?.form === form ? was : null;
    const hurt = !!old?.hurt || (n.hp ?? 0) > 0;
    return { index: n.index, form, hurt, hp: hurt ? n.hp ?? old?.hp ?? null : null, x: n.tileX ?? n.x - 2, z: n.tileZ ?? n.z - 2 };
}
export const killed = (q: Queen | null, visible: boolean) => !visible && q?.form === 2 && q.hurt && q.hp === 0;

/** Tiles from p to the edge of her body: 1 is next to her, 0 is under her. */
export const gap = (p: Pt, q: Pt) => Math.max(q.x - p.x, p.x - q.x - 4, q.z - p.z, p.z - q.z - 4, 0);
const tiles = (a: Pt, b: Pt) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const key = (x: number, z: number) => `${x},${z}`;

/** Every tile of her chamber you can walk to. The path map calls the void outside its walls walkable too. */
export function chamberFloor(): Set<string> {
    const seen = new Set([key(LANDING.x, LANDING.z)]), todo = [LANDING];
    for (let p = todo.pop(); p; p = todo.pop()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = p.x + dx, z = p.z + dz;
        if (x < 3456 || x > 3519 || z < 9472 || z > 9535 || seen.has(key(x, z)) || !isTileWalkable(0, x, z)) continue;
        seen.add(key(x, z)); todo.push({ x, z });
    }
    return seen;
}
function clearShot(a: Pt, q: Pt, floor: Set<string>) {
    const b = { x: Math.min(Math.max(a.x, q.x), q.x + 4), z: Math.min(Math.max(a.z, q.z), q.z + 4) }, n = tiles(a, b);
    for (let i = 0; i < n; i++) if (!floor.has(key(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.z + (b.z - a.z) * i / n)))) return false;
    return true;
}
/** Where the archer stands: 6-7 tiles off with a clear shot, out of the splash on teammates, away from the guardians, close by. */
export function standOff(me: Pt, q: Pt, mates: Pt[], floor: Set<string>): Pt | null {
    let best: Pt | null = null, top = -Infinity;
    for (let x = q.x - 7; x <= q.x + 11; x++) for (let z = q.z - 7; z <= q.z + 11; z++) {
        const p = { x, z };
        if (gap(p, q) < 6 || !floor.has(key(x, z)) || !clearShot(p, q, floor)) continue;
        const score = 100 * Number(mates.every(m => tiles(p, m) > 5)) + 50 * Number(GUARDIANS.every(g => tiles(p, g) > 10)) - tiles(p, me);
        if (score > top) { top = score; best = p; }
    }
    return best;
}
/** The first two melee bots take her east and west sides: 6 tiles apart, so her spines hit only one of them. The next two take north and south. */
export function meleeSide(i: number, q: Pt, floor: Set<string>): Pt | null {
    const at = { E: { x: q.x + 5, z: q.z + 2 }, W: { x: q.x - 1, z: q.z + 2 }, N: { x: q.x + 2, z: q.z + 5 }, S: { x: q.x + 2, z: q.z - 1 } };
    return [[at.E, at.S, at.N, at.W], [at.W, at.N, at.S, at.E], [at.N, at.S, at.W, at.E], [at.S, at.N, at.E, at.W]][i % 4]!.find(p => floor.has(key(p.x, p.z))) ?? null;
}

const PHASES = ['prep', 'shantay', 'hall', 'chamber', 'fight', 'leave', 'home', 'failed', 'dead'] as const;
type Phase = typeof PHASES[number];
export type Fell = Pt & { level: number; at: number };
export type Beat = { bot: string; phase: Phase; at: number; hp: number; food: number; prayer: number; x: number; z: number; fell?: Fell };
/** What a player drops is his alone for 100 ticks (40 s) and gone after 200. From the hall to the chamber takes about 10 s. */
export const FETCH_FROM = 33_000, GONE = 78_000;
/** What LOOTER does next: fetch someone's things, wait, or go home. */
export function looterNext(mates: { bot: string; beat: Beat | null }[], fetched: Set<string>, now: number): { fetch: string; fell: Fell } | 'wait' | 'home' {
    const lying = mates.filter(m => m.beat?.fell && !fetched.has(m.bot) && now - m.beat.fell.at < GONE).sort((a, b) => a.beat!.fell!.at - b.beat!.fell!.at)[0];
    if (lying) return now - lying.beat!.fell!.at >= FETCH_FROM ? { fetch: lying.bot, fell: lying.beat!.fell! } : 'wait';
    const over = (b: Beat | null) => !b || PHASES.indexOf(b.phase) >= PHASES.indexOf('home') || now - b.at > SILENT_MS;
    return mates.every(m => over(m.beat)) ? 'home' : 'wait';
}
export const SILENT_MS = 15_000;
/** Why the team is broken, or null. Before the first meeting (`strict` off) a silent bot may just not have started yet. */
export function teamBroken(mates: { bot: string; beat: Beat | null }[], now: number, strict: boolean): string | null {
    for (const { bot, beat } of mates) {
        if (beat && PHASES.indexOf(beat.phase) >= PHASES.indexOf('leave')) return `${bot} is out (${beat.phase})`;
        if (strict && (!beat || now - beat.at > SILENT_MS)) return `${bot} went silent`;
    }
    return null;
}
/** Why this bot should leave, or null. When she is nearly dead it stays down to its last shark. */
export function leaveWhy(s: { food: number; prayer: number; pots: number }, q: Queen | null, broken: string | null): string | null {
    if (broken) return broken;
    const dying = q?.form === 2 && q.hp !== null && q.hp <= 40;
    if (s.food < (dying ? 1 : 4)) return 'food low';
    if (s.prayer < 15 && !s.pots) return 'prayer low';
    return null;
}
/** 0 first, -1 leaves it. The archer's own arrows lie around in small piles; only a drop has 100. */
export function lootRank(name: string, count: number, ranger: boolean): number {
    if (/^(bones|lobster|shark|rope|vial|iron arrow)$/i.test(name) || ARROWS.test(name) && count < 100 && !ranger) return -1;
    return /^dragon /i.test(name) ? 0 : /^rune (?!arrow)|half|key|battlestaff/i.test(name) ? 1 : 2;
}
/** Whether to eat a shark to make room for loot. Ordinary loot never costs the food for the next kill. */
export const eatForRoom = (rank: number, food: number) => food > (rank < 2 ? 4 : NEXT_KILL_FOOD);

// ---- The trip ----

const main = () => runScript(async ({ bot, sdk }) => {
    const NAME = process.env.BOT_USERNAME!.toLowerCase(), fetcher = NAME === LOOTER, fighting = TEAM.includes(NAME), looter = fetcher && !fighting, MATES = [...new Set([...TEAM, LOOTER])].filter(b => b && b !== NAME), ranger = RANGERS.includes(NAME);
    const h = helpers(bot, sdk), mory = morytania(bot, sdk);
    const me = () => sdk.getState()!.player!, here = (): Pt => ({ x: me().worldX, z: me().worldZ });
    const prayer = () => sdk.getSkill('Prayer')!, near = (t: Pt, d: number) => tiles(here(), t) <= d;
    const life = me().lifeId, dead = () => me().isDead || me().lifeId !== life;
    const underground = () => me().worldZ > 6000;
    const inHiveMap = () => me().worldX >= 3456 && me().worldX < 3520 && me().worldZ >= 9472 && me().worldZ < 9536;
    const chamber = () => inHiveMap() && me().level === 0, hive = () => inHiveMap() && me().level === 2;
    const worn = (re: RegExp) => sdk.getEquipment().some(e => re.test(e.name));

    // ---- Heartbeats ----
    const file = (b: string) => `${import.meta.dir}/kq_${b}_progress.json`;
    let phase: Phase = 'prep';
    let spot = { ...here(), level: me().level }, fell: Fell | undefined;
    const beat = () => {
        if (me().lifeId === life) spot = { ...here(), level: me().level };
        if (dead()) fell ??= { ...spot, at: Date.now() };
        saveProgress(file(NAME), { bot: NAME, phase, at: Date.now(), hp: me().hp, food: h.count(FOOD), prayer: prayer().level, ...here(), fell } satisfies Beat);
    };
    const last: Record<string, Beat | null> = {};
    const mates = () => MATES.map(b => {
        try { last[b] = JSON.parse(readFileSync(file(b), 'utf-8')); } catch { /* being replaced or not there yet: keep the last one */ }
        return { bot: b, beat: last[b] ?? null };
    });
    const enter = (p: Phase) => { phase = p; beat(); console.log(`phase: ${p} at ${h.pos()}`); };
    async function meet(p: Phase, seconds: number) {
        enter(p);
        for (const end = Date.now() + seconds * 1000; ;) {
            const all = mates(), broken = teamBroken(all, Date.now(), p !== 'shantay');
            if (dead()) throw new Error('died');
            if (broken) throw new Error(broken);
            const late = all.filter(m => !(p === 'chamber' && !TEAM.includes(m.bot))).filter(m => !m.beat || Date.now() - m.beat.at > SILENT_MS || PHASES.indexOf(m.beat.phase) < PHASES.indexOf(p));
            if (!late.length) return console.log(`met at ${p}: ${[NAME, ...MATES].join(', ')}`);
            if (Date.now() > end) throw new Error(`waited ${seconds}s at ${p} for ${late.map(m => m.bot).join(', ')}`);
            await tend();
            await sdk.waitForTicks(1);
        }
    }
    function record(change: (p: { kills: number; deaths: Record<string, number>; loot: Record<string, number> }) => void) {
        updateProgress(`${import.meta.dir}/kq_progress.json`, { kills: 0, deaths: {}, loot: {} }, change);
    }

    // ---- Staying alive: called every tick of the fight and on every walk ----
    const PRAYERS = ranger || looter ? ['protect_from_magic', 'protect_items'] as const : ['protect_from_magic', 'protect_items', 'ultimate_strength', 'incredible_reflexes'] as const;
    let praying = false, tending = false;
    const poisoned = () => sdk.getState()!.gameMessages.filter(m => m.type === 0 && /you have been poisoned/i.test(m.text)).reduce((t, m) => Math.max(t, m.tick), 0);
    let cured = poisoned();
    async function drink(re: RegExp, why: string) {
        const pot = sdk.getInventory().filter(i => re.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0];   // lowest dose first
        const opt = pot?.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (!pot || !opt) return;
        await sdk.sendUseItem(pot.slot, opt.opIndex);
        // A sip right after another, or during a teleport, can be refused without a word.
        const down = await sdk.waitForCondition(() => sdk.getInventory().find(i => i.slot === pot.slot)?.id !== pot.id, 2_400).then(() => true, () => false);
        console.log(`${down ? 'drank' : 'could not drink'} ${pot.name}: ${why}, prayer ${prayer().level}`);
        return down;
    }
    async function tend() {
        if (tending || dead()) return;
        tending = true;
        try {
            if (me().hp <= EAT_AT && h.has(FOOD)) { const hp = me().hp; await bot.eatFood(FOOD); console.log(`ate at ${hp}, ${h.count(FOOD)} left`); }
            if (praying && prayer().level < SIP_AT && h.has(POT)) await drink(POT, 'prayer low');
            if (praying && prayer().level > 0) for (const p of PRAYERS) if (!sdk.isPrayerActive(p)) await bot.activatePrayer(p);
            const t = poisoned();
            if (t > cured && await drink(ANTI, 'poisoned')) cured = t;
        } finally { tending = false; }
    }
    async function stopPraying() { praying = false; await bot.deactivateAllPrayers(); }

    // ---- Getting about ----
    async function go(t: Pt, label: string, d = 4) {
        const timer = setInterval(() => void tend().catch(() => {}), 800);
        try { for (let i = 0; i < 12 && !near(t, d) && !dead(); i++) await h.walk(t, label, Math.max(0, d - 1)); }   // h.walk pays the Al Kharid toll
        finally { clearInterval(timer); }
        if (dead()) throw new Error('died');
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    async function use(name: RegExp, op: RegExp, ok: () => boolean) {
        for (let i = 0; i < 6 && !ok() && !dead(); i++) {
            await tend();
            const near = (await sdk.scanNearbyLocs(8)).filter(l => name.test(l.name)).sort((a, b) => a.distance - b.distance);
            const l = near.find(l => l.optionsWithIndex.some(o => op.test(o.text)));
            // A hole without a rope has no Climb-down. A teammate's rope lasts 200 ticks, so usually only the first bot needs its own.
            if (!l && name === HOLE && near[0] && h.has(ROPE)) { await bot.useItemOnLoc(ROPE, near[0]); await sdk.waitForTicks(2); continue; }
            if (l) await bot.interactLoc(l, op);
            await sdk.waitForCondition(s => ok() || s.dialog.isOpen, 5_000).catch(() => {});
            if (!ok()) await h.chat([/doesn't scare me/i]);
            await sdk.waitForCondition(ok, 3_000).catch(() => {});
        }
        if (dead()) throw new Error('died');
        if (!ok()) { await h.scan(`no way past ${name}`); throw new Error(`stuck: ${name} at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        await sdk.waitForTicks(1);
    }
    const GATE = /^shantay pass$/i, THROUGH = /^(go|walk|pass)-?\s?through$/i, HOLE = /^tunnel entrance$/i;

    async function teleport() {
        const from = h.pos(), t0 = Date.now();
        for (let i = 0; i < 10 && inHiveMap() && !dead() && RUNES.every(([re, n]) => h.count(re) >= n / 2); i++) {
            await tend();
            await sdk.sendClickComponent(Spells.VARROCK_TELEPORT);
            await sdk.waitForCondition(() => !inHiveMap(), 3_000).catch(() => {});
        }
        console.log(inHiveMap() ? `teleport failed at ${from}: ${h.messages().slice(-2).join(' ')}` : `teleported out in ${((Date.now() - t0) / 1000).toFixed(1)}s from ${from} to ${h.pos()}, hp ${me().hp}`);
    }
    /** Out of the chamber, the hive and the desert, from wherever this bot is. */
    async function escape() {
        if (inHiveMap()) { praying = chamber(); await teleport(); }
        if (chamber()) { praying = true; await go(LANDING, 'the exit rope', 2); await use(ROPE, /climb-up/i, hive); }
        await stopPraying();
        if (hive()) { await go(HIVE_ROPE, 'the rope out'); await use(ROPE, /climb-up/i, () => !underground()); }
        if (inDesert(here())) { await go(PASS_SOUTH, 'the pass'); await use(GATE, THROUGH, () => !inDesert(here())); }
        if (underground()) throw new Error(`stuck: this is not the hive: ${h.pos()}`);
        const varrock = tiles(here(), VARROCK) < 60;
        await openBankAt(varrock ? VARROCK : KHARID);
        await depositAll();
        // Her guardians' poison does about 100 damage in all: never stand at the bank with it.
        for (let i = 0; i < 3 && poisoned() > cured; i++) {
            await take(ANTI, 1);
            await bot.closeBank();
            await tend();
            await openBankAt(varrock ? VARROCK : KHARID);
            await depositAll();
        }
        if (poisoned() > cured) console.log('warning: home, but still poisoned');
        await bot.closeBank();
        console.log(`home: banked at ${varrock ? 'Varrock' : 'Al Kharid'}, hp ${me().hp}`);
    }

    // ---- Preparing ----
    async function openBankAt(t: Pt) {
        await go(t, 'the bank');
        const r = await bot.openBank();
        if (!r.success) throw new Error(`bank won't open: ${r.message}`);
    }
    async function depositAll() {
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
    }
    async function take(re: RegExp, n: number) {   // fullest potions first
        for (const it of sdk.getBankItems().filter(i => re.test(i.name)).sort((a, b) => b.name.localeCompare(a.name))) {
            const need = n - h.count(re);
            if (need > 0) await bot.withdrawItem(it, Math.min(need, it.count));
        }
    }
    const ROPES = fetcher ? 3 : 2;   // one more to go down a second time
    async function prepare() {
        if (mory.there() && me().level === 0 || mory.below()) await mory.cross(false);
        if (underground() || me().level > 0) throw new Error(`start on the surface, not at ${h.pos()}`);
        if (prayer().baseLevel < 43 || sdk.getSkill('Magic')!.baseLevel < 25) throw new Error('needs Prayer 43 and Magic 25');
        const gear: Record<string, RegExp[]> = looter ? {} : ranger ? GEAR.ranged : fetcher ? { ...GEAR.melee, weapon: [/^rune longsword$/i] } : GEAR.melee, allowed = Object.values(gear).flat();
        // A trip that ended at Al Kharid's bank left no coins for the toll gate.
        if (here().x >= 3268 && here().z > 3110 && here().z < 3330 && h.count(COINS) < 10) { await openBankAt(KHARID); await take(COINS, COINS_NEEDED); await bot.closeBank(); }
        await openBankAt(DRAYNOR);
        await depositAll();
        await bot.closeBank();
        for (const e of [...sdk.getEquipment()]) if (!allowed.some(re => re.test(e.name))) await bot.unequipItem(e);
        await openBankAt(DRAYNOR);
        await depositAll();
        const best: RegExp[] = [];
        for (const slot of Object.values(gear)) {
            const arrows = slot === GEAR.ranged.arrows, owned = (re: RegExp) => [...sdk.getEquipment(), ...sdk.getBankItems()].filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);
            const re = arrows ? slot.find(re => owned(re) >= MIN_ARROWS) : slot.find(re => owned(re) > 0);
            if (re) best.push(re);
            if (re && (arrows || !worn(re))) await take(re, arrows ? 1000 : 1);
        }
        await take(FOOD, Math.max(0, Math.ceil((me().maxHp - me().hp) / 20)));
        await bot.closeBank();
        for (const re of best) if (h.has(re)) await bot.equipItem(re);   // not `allowed`: the old weapon is in the pack now, and would go straight back on
        for (let i = 0; i < 6 && me().hp < me().maxHp - 19 && h.has(FOOD); i++) await bot.eatFood(FOOD);
        const missing = Object.entries(gear).filter(([, slot]) => !slot.some(re => worn(re))).map(([slot]) => slot);
        if (missing.length && DRILL) console.log(`warning: no ${missing.join(', ')}, but it's only a drill`);
        else if (missing.length) throw new Error(`missing ${missing.join(', ')} (not in the bank, or this bot can't wear it: ${h.messages().slice(-2).join(' ')})`);
        const extra = sdk.getEquipment().filter(e => !allowed.some(re => re.test(e.name)));
        if (extra.length) throw new Error(`still wearing ${extra.map(e => e.name).join(', ')}`);
        if (ranger && (sdk.getEquipment().find(e => ARROWS.test(e.name))?.count ?? 0) < MIN_ARROWS) throw new Error(`fewer than ${MIN_ARROWS} arrows`);

        await openBankAt(DRAYNOR);
        await depositAll();
        await take(COINS, COINS_NEEDED);
        await take(ROPE, ROPES);
        await take(POT, 4);
        await take(ANTI, 1);
        for (const [re, n] of RUNES) await take(re, n);
        if (NAME === TEAM[0]) for (const b of BOOSTS) await take(b.re, 1);
        await take(FOOD, Math.min(looter ? 12 : 28, h.freeSlots() - (ROPES - h.count(ROPE)) - 1));   // room for the ropes and the pass
        await bot.closeBank();
        console.log(`packed: ${h.count(FOOD)} sharks, ${h.count(POT)} prayer potions, ${h.count(ANTI)} antipoison, ${h.count(ROPE)} ropes, ${h.count(COINS)} coins | worn ${sdk.getEquipment().map(e => e.count > 1 ? `${e.name} x${e.count}` : e.name).join(', ')}`);
        if (RUNES.some(([re, n]) => h.count(re) < n)) throw new Error('no runes for two Varrock Teleports');
        if (h.count(FOOD) < (looter ? 10 : 14)) throw new Error(`only ${h.count(FOOD)} sharks`);
        if (h.count(POT) < 3) throw new Error(`only ${h.count(POT)} prayer potions`);
        if (!h.has(ANTI)) console.log('warning: no antipoison banked (the guardians are poisonous)');

        for (let i = 0; i < 4 && h.count(ROPE) < ROPES; i++) { await go(NED, 'Ned'); await h.talk(/^ned$/i, [/i would like some rope/i, /please sell me some rope/i]); }
        if (h.count(ROPE) < ROPES) throw new Error(`only ${h.count(ROPE)} ropes, Ned sold none`);
        if (prayer().level < prayer().baseLevel) {   // on the way, and saves potions
            await go(ALTAR, 'the Lumbridge altar', 2);
            const altar = (await sdk.scanNearbyLocs(5)).find(l => /altar/i.test(l.name) && l.optionsWithIndex.some(o => /pray/i.test(o.text)));
            if (altar) await bot.interactLoc(altar, /pray/i);
            await sdk.waitForCondition(() => prayer().level >= prayer().baseLevel, 5_000).catch(() => {});
        }
        await go(SHANTAY, 'Shantay');
        for (let i = 0; i < 5 && !h.has(PASS); i++) {   // Shantay may be busy with another bot
            if ((await bot.openShop(/^shantay$/i)).success) { await bot.buyFromShop(PASS, 1); await bot.closeShop(); }
            if (!h.has(PASS)) await sdk.waitForTicks(4);
        }
        if (!h.has(PASS)) throw new Error('no pass from Shantay');
        if (ranger) {
            const cs = sdk.getState()!.combatStyle, rapid = cs?.styles.find(s => /rapid/i.test(s.name));
            if (rapid && cs!.currentStyle !== rapid.index) await sdk.sendSetCombatStyle(rapid.index);
        }
    }

    async function travel() {
        await go(SHANTAY, 'the gate', 1);   // `use` only looks 8 tiles around, and buying the pass can end 10 away
        await use(GATE, THROUGH, () => inDesert(here()));
        await go(HIVE_HOLE, 'the hive hole');
        await use(HOLE, /climb-down/i, hive);
        await go(HALL, 'the hall before her hole', 3);
        await meet('hall', 180);
        if (looter || DRILL === 'hall') return;
        await down();
        await meet('chamber', 40);
    }
    async function down() {
        await go(QUEEN_HOLE, 'her hole', 1);
        if (prayer().level < 70) await drink(POT, 'topping up');
        praying = true;
        for (let i = 0; i < 4 && !sdk.isPrayerActive('protect_from_magic'); i++) { await tend(); await sdk.waitForTicks(1); }
        if (!sdk.isPrayerActive('protect_from_magic')) throw new Error('Protect from Magic is not on');
        await use(HOLE, /climb-down/i, chamber);
    }

    /** No fight. The first bot drops coins and says it fell there, so LOOTER does what it would after a death. */
    async function drill(): Promise<string> {
        const coins = sdk.getInventory().find(i => COINS.test(i.name));
        if (NAME === TEAM[0] && coins) {
            await sdk.sendDropItem(coins.slot);
            await sdk.waitForCondition(() => !h.has(COINS), 3_000);
            fell = { ...here(), level: me().level, at: Date.now() };
            console.log(`drill: dropped ${coins.count} coins at ${h.pos()}`);
        }
        // The landing is out of her sight, so go to her: teleporting while she attacks is the point.
        for (const end = Date.now() + 40_000, from = me().hp; chamber() && Date.now() < end && !dead(); await sdk.waitForTicks(1)) {
            const n = sdk.getNearbyNpcs().find(isQueen), d = n ? tiles(here(), n) : null;
            if (d !== null && d <= 12 && me().hp < from) { console.log(`drill: hp ${from} to ${me().hp}, queen ${d} tiles away, magic ${sdk.isPrayerActive('protect_from_magic')}`); return 'hit by the queen'; }
            await tend();
            if (d === null || d > 8) await sdk.sendWalk(LAIR.x, LAIR.z);
        }
        return 'drill over';
    }

    /** After fighting: back up the rope, because nobody else sees a dead bot's things for 40 s and she is still down there. */
    async function comeBack(): Promise<string> {
        await go(LANDING, 'the exit rope', 2);
        await use(ROPE, /climb-up/i, hive);
        praying = false; await bot.deactivateAllPrayers();
        await go(HALL, 'the hall', 3);
        return standBy();
    }

    async function standBy(): Promise<string> {
        const fetched = new Set<string>();
        for (; ; await sdk.waitForTicks(1)) {
            if (dead()) return 'died';
            await tend();
            const next = looterNext(mates(), fetched, Date.now());
            if (next === 'home') return fetched.size ? `fetched for ${[...fetched].join(', ')}` : 'nobody fell';
            if (next === 'wait') continue;
            const { fetch, fell: at } = next;
            fetched.add(fetch);
            console.log(`${fetch} fell at ${at.x},${at.z} level ${at.level}, going`);
            if (at.level === 0 && at.z > 6000 && hive()) await down();
            if (me().level !== at.level || at.z < 6000) { console.log(`${fetch}'s things are out of reach`); continue; }
            await go(at, `${fetch}'s things`, 1);
            await loot(at, Math.max(5_000, at.at + GONE - Date.now()));
            if (chamber()) return `fetched for ${[...fetched].join(', ')}`;   // no place to wait
        }
    }

    // ---- The fight ----
    async function loot(at: Pt, wait = 5_000) {
        const best = () => sdk.getState()!.groundItems.filter(g => tiles(g, at) <= 4 && lootRank(g.name, g.count, ranger) >= 0 && !skip.has(`${g.id},${g.x},${g.z}`))
            .sort((a, b) => lootRank(a.name, a.count, ranger) - lootRank(b.name, b.count, ranger) || a.distance - b.distance)[0];
        const skip = new Set<string>();
        // Only whoever did the most damage sees the drop for its first 100 ticks.
        await sdk.waitForCondition(() => !!best() || dead(), wait).catch(() => {});
        // She is back 40 s after a kill, and the prayers are off in here.
        for (const until = Date.now() + 20_000; Date.now() < until && !dead();) {
            const g = best(); if (!g) break;
            await tend();
            if (h.freeSlots() === 0) {
                if (!eatForRoom(lootRank(g.name, g.count, ranger), h.count(FOOD))) { skip.add(`${g.id},${g.x},${g.z}`); continue; }
                await bot.eatFood(FOOD);
            }
            const r = await bot.pickupItem(g);
            if (!r.success) { skip.add(`${g.id},${g.x},${g.z}`); continue; }
            const { name, count } = g;
            console.log(`loot: ${name} x${count}`);
            record(p => { p.loot[name] = (p.loot[name] ?? 0) + count; });
        }
    }

    async function fight(): Promise<string> {
        const floor = chamberFloor(), side = TEAM.filter(b => !RANGERS.includes(b)).indexOf(NAME), t0 = Date.now();
        let q: Queen | null = null, form = 0, sent = 0, walked = 0, placed = true, moved = 0, logged = 0, kills = 0, seen = Date.now();
        enter('fight');
        for (; ; await sdk.waitForTicks(1)) {
            if (dead()) return 'died';
            const n = sdk.getNearbyNpcs().find(isQueen), tick = sdk.getState()!.tick, all = mates();
            q = track(q, n);
            if (killed(q, !!n)) {
                kills++; seen = Date.now();
                console.log(`KILL ${kills} after ${Math.round((Date.now() - t0) / 1000)}s: hp ${me().hp}, food ${h.count(FOOD)}, prayer ${prayer().level}`);
                await stopPraying();
                await loot(q!);
                q = null; form = 0;
                if (kills >= KILLS) return 'kills reached';
                if (h.count(FOOD) < NEXT_KILL_FOOD) return 'not enough food for another';
                continue;
            }
            if (n && !form) { placed = false; moved = tick; }
            if (q && q.form !== form) { console.log(`form ${q.form} at ${q.x},${q.z}`); form = q.form; sent = 0; }   // the change cancels every attack on her
            const why = leaveWhy({ food: h.count(FOOD), prayer: prayer().level, pots: h.count(POT) }, q, teamBroken(all, Date.now(), true));
            if (why) return why;
            if (Date.now() - logged > 10_000) {
                logged = Date.now();
                console.log(`${Math.round((Date.now() - t0) / 1000)}s queen ${n && q ? `form ${q.form} hp ${q.hp ?? '?'} at ${q.x},${q.z}` : 'not seen'} | me hp ${me().hp} food ${h.count(FOOD)} prayer ${prayer().level} at ${me().worldX},${me().worldZ}${q ? ` gap ${gap(here(), q)}` : ''} magic ${sdk.isPrayerActive('protect_from_magic')} hitting her ${!!n && me().combat.targetIndex === n.index} | ${all.map(({ bot: b, beat: s }) => `${b} hp ${s!.hp} food ${s!.food} prayer ${s!.prayer} at ${s!.x},${s!.z}`).join(' | ')}`);
            }
            if (n) praying = true;
            await tend();
            if (!n || !q) {
                if (Date.now() - seen > 120_000) return 'no queen';   // she respawns after 100 ticks (40 s)
                if (kills && Date.now() - seen > 20_000) praying = true;   // before she is back: she can rise right beside the team
                if (!near(LAIR, 2) && tick - walked > 3) { walked = tick; await sdk.sendWalk(LAIR.x, LAIR.z); }
                continue;
            }
            seen = Date.now();
            const d = gap(here(), q);
            // Never bot.attack here: it first walks to within 2 tiles of her middle, which is under her.
            // Up to 20 ticks to get into place, then fight from wherever he is; the attack itself walks him into range.
            if (placed && tick - moved > 40 && (ranger ? d < 5 || d > 7 : d === 0 || d > 3)) { placed = false; moved = tick; }
            if (!placed) {
                const spot = ranger ? standOff(here(), q, all.filter(m => TEAM.includes(m.bot)).map(m => m.beat!), floor) : meleeSide(side, q, floor);
                if (!spot || near(spot, 0) || tick - moved > 20) { placed = true; sent = 0; }
                else {
                    if (tick - walked > 2) { walked = tick; await sdk.sendWalk(spot.x, spot.z); }
                    continue;
                }
            }
            for (const b of ranger ? [] : BOOSTS) if (sdk.getSkill(b.skill)!.level <= sdk.getSkill(b.skill)!.baseLevel + 3 && h.has(b.re)) await drink(b.re, b.skill);
            // Eating, drinking and a guardian's bite can all take him off her. The odd repeat costs nothing.
            if (me().combat.targetIndex !== n.index && tick - sent > 2 || tick - sent > 20) {
                sent = tick;
                const r = await sdk.sendInteractNpc(n.index, n.optionsWithIndex.find(o => /attack/i.test(o.text))?.opIndex ?? 2);
                if (!r.success) console.log(`attack failed: ${r.message}`);
            }
        }
    }

    const getOut = async () => {
        for (let i = 0; i < 3; i++) {
            try { await escape(); return true; }
            catch (e) { console.log(`escape: ${(e as Error).message}`); if (dead()) return false; }
        }
        return false;
    };

    await bot.closeInterface();
    if (process.env.STEP === 'escape') { if (await getOut()) console.log('done: escaped'); return; }
    if (!fighting && !looter) { console.log(`not going: ${NAME} is not in TEAM ${TEAM.join(',')}`); return; }
    const timer = setInterval(beat, 1000);
    try {
        try { await prepare(); }
        catch (e) { enter('failed'); console.log(`not going: ${(e as Error).message}`); return; }
        let why: string;
        try {
            await meet('shantay', 20 * 60);
            await travel();
            why = looter ? await standBy() : DRILL ? await drill() : await fight();
            if (fetcher && fighting && !DRILL && !dead() && h.count(FOOD) >= 4 && mates().some(m => m.beat?.fell)) { console.log(`${why}: up to wait for the things`); why = await comeBack(); }
        } catch (e) { why = (e as Error).message; }
        console.log(`leaving: ${why} | hp ${me().hp} food ${h.count(FOOD)} prayer ${prayer().level} at ${h.pos()}`);
        if (!dead()) { enter('leave'); if (await getOut()) { enter('home'); console.log(`done: ${why}`); return; } }
        if (dead()) {
            enter('dead');
            record(p => { p.deaths[NAME] = (p.deaths[NAME] ?? 0) + 1; });
            console.log(`done: died (${why}). The rest of the gear lies where it fell for 200 ticks.`);
        }
    } finally { clearInterval(timer); }
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
