import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import type { PrayerName } from '../../sdk/types';
import type { Pt } from '../shared/lib';
import { morytania } from '../shared/morytania';
import { questing } from '../shared/quest';

// One Barrows run: Varrock bank, over the river, the swamp boat, dig into each crypt, kill the brother, then the tunnels, the puzzle door and the chest, and home by teleport.
// Whip for Ahrim and Karil, Fire Wave for the four in heavy armour (a bot without a whip: magic shortbow for Ahrim, Fire Wave for the rest), always the one protection prayer that stops them. The kills are kept on the server, so a run can be stopped and taken up again.
//   . bots/shared/busy.sh; bun --env-file=bots/sam/bot.env bots/sam/barrows.ts
//   RUNS=10   that many runs in a row      BROTHERS=karil,ahrim   only these, without the chest
const WHIP = 4151, STAFF = 1387, SPADE = 952, SHARK = 385, LAW = 563, AIR = 556, FIRE = 554, BLOOD = 565, SUPER_ATTACK = [149, 147, 145], PRAYER = [143, 141, 139];
const BOW = 861, ARROWS = [892, 890, 888, 886, 884, 882], BOW_GEAR = [[1149, 1163], [1731], [2503, 1113], [2497, 1079], [2491]];   // arrows and armour, best first
/** Barrows armour becomes another item as it wears out: the new one, then four used ones. The broken one after those can't be worn. */
const WORN: Record<number, number> = { 4753: 4976, 4757: 4988, 4759: 4994 };   // Verac's helm, brassard, plateskirt
export const versions = (id: number): number[] => { const e = Object.entries(WORN).find(([n, used]) => id === +n || id >= used && id < used + 4); return e ? [+e[0], ...[0, 1, 2, 3].map(i => e[1] + i)] : [id]; };
/** The broken one of a Barrows piece, if it is one. */
export const broken = (id: number): number | undefined => { const used = WORN[versions(id)[0]!]; return used && used + 4; };
const HELM = [...versions(4753), 1163], AMULET = 1725, BODY = [...versions(4757), 3140, 1113], LEGS = [...versions(4759), 4087, 1079], SHIELD = [1187, 1201];   // Verac's, then dragon, then rune; amulet of strength
const PRAYER_SET = [1718, 544, 542, 3839];   // holy symbol, monk's robes, god book: prayers last 1.8 times as long. He goes with the pieces he has
/** Drinks below this many points: more than one drain takes while a brother lives. */
export const DRINK = 15;
/** What to take for this many potions: the 2-dose ones first, but two full ones at least, and a 1-dose one on top. */
export const potions = (n: number, twos: number, ones: number): [number, number][] => { const two = Math.min(twos, n - 2); return ([[139, n - two], [141, two], [143, Math.min(ones, 1)]] as [number, number][]).filter(([, k]) => k > 0); };
/** What the chest counts of everything killed, and what the six brothers bring of it. More kills than that only cost prayer. */
export const ENOUGH = 1000 - 2 * 98 - 4 * 115;
type Brother = { npc: number; hill: Pt; tomb: number; stairs: number; pray: PrayerName; whip: boolean };
export const BROTHERS: Record<string, Brother> = {
    karil: { npc: 2028, hill: { x: 3566, z: 3276 }, tomb: 6822, stairs: 6705, pray: 'protect_from_missiles', whip: true },
    ahrim: { npc: 2025, hill: { x: 3564, z: 3289 }, tomb: 6821, stairs: 6702, pray: 'protect_from_magic', whip: true },
    dharok: { npc: 2026, hill: { x: 3574, z: 3297 }, tomb: 6771, stairs: 6703, pray: 'protect_from_melee', whip: false },
    guthan: { npc: 2027, hill: { x: 3577, z: 3282 }, tomb: 6773, stairs: 6704, pray: 'protect_from_melee', whip: false },
    torag: { npc: 2029, hill: { x: 3554, z: 3282 }, tomb: 6772, stairs: 6706, pray: 'protect_from_melee', whip: false },
    verac: { npc: 2030, hill: { x: 3557, z: 3297 }, tomb: 6823, stairs: 6707, pray: 'protect_from_melee', whip: false },
};
type Side = 'n' | 'e' | 's' | 'w';
/** The nine rooms, `column,row` from the south-west; the chest is in 1,1. Each passage has the same letter at both ends: [letter, room, its side, room, its side]. */
export const PASSAGES: [string, string, Side, string, Side][] = [
    ['a', '0,2', 'n', '2,2', 'n'], ['b', '0,2', 'w', '0,0', 'w'], ['c', '0,2', 's', '0,1', 'n'], ['d', '0,2', 'e', '1,2', 'w'], ['e', '1,2', 's', '1,1', 'n'], ['f', '1,2', 'e', '2,2', 'w'],
    ['g', '2,2', 's', '2,1', 'n'], ['h', '2,2', 'e', '2,0', 'e'], ['i', '0,1', 'e', '1,1', 'w'], ['j', '1,1', 'e', '2,1', 'w'], ['k', '0,1', 's', '0,0', 'n'], ['l', '1,1', 's', '1,0', 'n'],
    ['m', '2,1', 's', '2,0', 'n'], ['n', '0,0', 'e', '1,0', 'w'], ['o', '1,0', 'e', '2,0', 'w'], ['p', '0,0', 's', '2,0', 's'],
];
const X0 = 55 * 64, Z0 = 151 * 64, CHEST = '1,1';
/** The room around this square of the tunnels, if it is not in a passage. */
export function roomAt(p: Pt): string | undefined {
    const x = p.x - X0 - 9, z = p.z - Z0 - 8, c = Math.floor(x / 17), r = Math.floor(z / 17);
    return x >= 0 && z >= 0 && c < 3 && r < 3 && x % 17 < 12 && z % 17 < 12 ? `${c},${r}` : undefined;
}
/** The two halves of the door on one side of a room. */
export function doorAt(room: string, side: Side): [Pt, Pt] {
    const [c, r] = room.split(',').map(Number) as [number, number], x = X0 + 9 + 17 * c, z = Z0 + 8 + 17 * r;
    const at = (dx: number, dz: number) => ({ x: x + dx, z: z + dz });
    return side === 'n' ? [at(5, 12), at(6, 12)] : side === 's' ? [at(5, -1), at(6, -1)] : side === 'e' ? [at(12, 5), at(12, 6)] : [at(-1, 5), at(-1, 6)];
}
/** The next door on the shortest way to the chest, past those known to be locked. */
export function nextDoor(from: string, locked: Set<string>): { letter: string; side: Side; to: string; far: Side } | undefined {
    const seen = new Set([from]);
    let edge: { at: string; first?: { letter: string; side: Side; to: string; far: Side } }[] = [{ at: from }];
    while (edge.length) {
        const next: typeof edge = [];
        for (const { at, first } of edge) for (const [letter, a, sa, b, sb] of PASSAGES) {
            if (locked.has(letter) || a !== at && b !== at) continue;
            const [side, to, far] = a === at ? [sa, b, sb] as const : [sb, a, sa] as const;
            if (seen.has(to)) continue;
            seen.add(to);
            const step = first ?? { letter, side, to, far };
            if (to === CHEST) return step;
            next.push({ at: to, first: step });
        }
        edge = next;
    }
}
/** The puzzle: models 6713 to 6736 are four sets of six, the right answer first, then two wrong ones and the row of three. */
export const answer = (models: number[]): number | undefined => models.find(m => m >= 6713 && m <= 6736 && (m - 6713) % 6 === 0);

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, slot, held } = q, only = process.env.BROTHERS?.split(',').map(s => s.trim()).filter(Boolean);
    for (const o of only ?? []) if (!BROTHERS[o]) throw new Error(`no brother called ${o}`);
    const started = Date.now(), say = (s: string) => console.log(`${Math.round((Date.now() - started) / 1000)}s ${s} | hp ${me().hp} prayer ${points()} sharks ${count(SHARK)}`);
    const points = () => sdk.getSkill('Prayer')!.level, count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((n, i) => n + i.count, 0);
    const below = () => me().worldZ > 9600 && me().worldX >= X0 && me().worldX < X0 + 64, tunnels = () => below() && me().level === 0;
    const npc = (index: number) => sdk.getNearbyNpcs().find(n => n.index === index && n.hp !== 0);
    /** Brothers another player woke: they stand in the same crypts and tunnels, and only that player can fight them. */
    const others = new Set<number>(), finds = (id: number) => sdk.getNearbyNpcs().find(n => n.id === id && n.hp !== 0 && !others.has(n.index));
    const now = () => Math.max(0, ...sdk.getState()!.gameMessages.map(m => m.observationId ?? 0)), heard = (re: RegExp, since: number) => sdk.getState()!.gameMessages.some(m => (m.observationId ?? 0) > since && re.test(m.text));

    /** Keeps these prayers up, then eats. Drinks only for a prayer he needs now: the crypts drain whatever points he holds, in use or not. */
    async function care(prayers: PrayerName[]) {
        const pot = () => PRAYER.map(slot).find(Boolean);
        if (!prayers.length) for (const p of sdk.getActivePrayers()) await bot.deactivatePrayer(p);
        else {   // before he eats: every hit it does not stop is up to 20
            const it = pot(); if (points() < DRINK && it) { const had = points(); await sdk.sendUseItem(it.slot, 1); await sdk.waitForCondition(() => points() > had, 2_000).catch(() => {}); }
            for (const p of prayers) if (points() > 0 && !sdk.isPrayerActive(p)) await bot.activatePrayer(p);
        }
        await q.eat(lurking ? 75 : 60);
        if (prayers.length && points() < 5 && !pot()) throw new Error('out of prayer');
    }
    async function wield(id: number) {
        const all = versions(id), b = broken(id), on = (ids: number[]) => sdk.getEquipment().some(e => ids.includes(e.id));
        for (let i = 0; i < 4 && !on(all); i++) {   // right after a potion, or with a window open, the game lets it pass
            if (i) { await bot.closeInterface(); await sdk.waitForTicks(1); }
            const it = all.map(slot).find(Boolean); if (it) await bot.equipItem(it); else break;
        }
        if (on(all)) return;
        if (b && (held(b) || on([b]))) return say(`${id} has broken: on without it`);
        throw new Error(`could not put on ${id}: ${q.last()}`);
    }
    const wear = async (ids: number[]) => { for (const id of ids) await wield(id); };
    /** The brother still loose in the tunnels: until he is dead he eats sooner. */
    let lurking: Brother | undefined;
    let extra = 0, MELEE: number[] = [], HOLY: number[] = [], main = WHIP, helm = 1163, owned = new Map<number, number>();
    /** Karil's magic level is 1, so without a whip Fire Wave is the way to him. */
    const byHand = (b: Brother) => b.whip && (main === WHIP || b !== BROTHERS.karil);
    /** What this bot owns, with everything in the bank. The staff of fire also pays the fire runes. */
    async function wardrobe() {
        const r = await bot.openBank(); if (!r.success) throw new Error(`the bank won't open: ${r.message}`);
        const has = (id: number) => sdk.getBankItems().some(i => i.id === id), best = (ids: number[]) => ids.find(has) ?? ids.at(-1)!;
        owned = new Map(sdk.getBankItems().map(i => [i.id, i.count])); main = has(WHIP) ? WHIP : BOW; helm = best(HELM);
        MELEE = main === WHIP ? [WHIP, AMULET, best(BODY), best(LEGS), best(SHIELD)] : [BOW, ...BOW_GEAR.flatMap(ids => ids.find(has) ?? [])]; HOLY = [STAFF, ...PRAYER_SET.filter(has)];
        await bot.closeBank();
    }
    /** Fights this one until it is gone. False if he left alive. */
    async function kill(index: number, name: string, b?: Brother): Promise<boolean> {
        const t0 = Date.now(), whip = !b || byHand(b), since = now();
        let casts = 0, hit = { at: t0, seen: since };   // when he last got at him
        while (npc(index)) {
            if (b && tunnels() && Date.now() - hit.at > 10_000 && heard(/can't reach/i, hit.seen)) { say(`${name} is behind a door`); return false; }   // on to the next door: he comes along
            if (heard(/someone else is fighting/i, since)) { others.add(index); return false; }
            if (!b && (heard(/already under attack/i, since) || Date.now() - t0 > 20_000)) return false;   // something else has hold of him: that one first
            if (Date.now() - t0 > 4 * 60_000) throw new Error(`${name} is still alive after four minutes`);
            await care(!b ? [] : b === BROTHERS.karil && whip && main === WHIP ? [b.pray, 'incredible_reflexes', 'ultimate_strength'] : [b.pray]);   // Karil comes first, on the altar's points, and takes twice as long without the other two
            const n = npc(index); if (!n) break;
            if (whip) {
                if (me().combat?.targetIndex !== index) await bot.attack(n); else hit = { at: Date.now(), seen: now() };
                await sdk.waitForCondition(() => !npc(index) || me().hp < 60 || b && points() < DRINK || me().combat?.targetIndex !== index, 3_000).catch(() => {});
            } else if ((await bot.castSpell(n, Spells.FIRE_WAVE)).success) { casts++; hit = { at: Date.now(), seen: now() }; }
            else if (count(BLOOD) < 1 || count(AIR) < 5) throw new Error('out of runes');
        }
        await sdk.waitForTicks(2);
        if (heard(/someone else is fighting/i, since)) { others.add(index); return false; }
        const won = !heard(/finish this later/i, since);
        say(`${won ? 'KILLED' : 'lost'} ${name} in ${Math.round((Date.now() - t0) / 1000)}s${casts ? `, ${casts} casts` : ''}`);
        return won;
    }
    /** Digs into his crypt and opens the sarcophagus. 'tunnel' when it hides the way down (he is somewhere in the tunnels then). */
    async function crypt(name: string, enter = false): Promise<'killed' | 'tunnel' | 'dead already' | 'lost'> {
        const b = BROTHERS[name]!;
        await q.go(b.hill, `${name}'s hill`, 1);
        await wear(byHand(b) ? MELEE : HOLY);
        const boost = SUPER_ATTACK.map(slot).find(Boolean); if (byHand(b) && main === WHIP && boost && sdk.getSkill('Attack')!.level < 105) await sdk.sendUseItem(boost.slot, 1);
        for (let i = 0; i < 4 && !below(); i++) { await sdk.sendUseItem(slot(SPADE)!.slot, 1); await sdk.waitForCondition(below, 4_000).catch(() => {}); }
        if (!below()) throw new Error(`digging on ${name}'s hill does nothing: ${q.last()}`);
        await sdk.waitForTicks(1); say(`in ${name}'s crypt`);
        others.clear(); for (const n of sdk.getNearbyNpcs()) if (n.id === b.npc) others.add(n.index);   // here before he searched
        await q.eat(60);
        for (let i = 0; i < 8; i++) {
            const t = (await sdk.scanNearbyLocs(20)).find(l => l.id === b.tomb);
            if (!t) { await sdk.waitForTicks(2); continue; }
            const since = now(), empty = () => heard(/don't find anything/i, since);
            await sdk.sendInteractLoc(t.x, t.z, t.id, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen || !!finds(b.npc) || empty(), 8_000).catch(() => {});
            await sdk.waitForCondition(s => s.dialog.isOpen || !!finds(b.npc), 1_500).catch(() => {});
            if (sdk.getState()!.dialog.isOpen) {
                await q.h.chat([enter ? /fearless/i : /no way/i]);
                if (!enter || await sdk.waitForCondition(tunnels, 5_000).then(() => true, () => false)) return 'tunnel';
                continue;
            }
            const n = finds(b.npc);
            if (n) { if (await kill(n.index, name, b)) return 'killed'; if (others.has(n.index)) continue; return 'lost'; }
            if (empty()) return 'dead already';
        }
        throw new Error(`nothing happens at ${name}'s sarcophagus: ${q.last()}`);
    }
    async function out(name: string) {
        for (const p of sdk.getActivePrayers()) await bot.deactivatePrayer(p);
        await q.use(BROTHERS[name]!.stairs, 'the stairs', () => !below());
    }
    /** Whatever came out of the door: a brother gets his own prayer and weapon, anything else the whip. */
    async function visitors(all = false) {
        for (const left = new Set<number>(); ;) {
            await sdk.waitForTicks(2);
            const bro = Object.entries(BROTHERS).find(([, b]) => { const n = finds(b.npc); return n && !left.has(n.index); });
            if (bro) { await care([bro[1].pray]); await wield(byHand(bro[1]) ? main : STAFF); const n = finds(bro[1].npc); if (n) { if (!await kill(n.index, bro[0], bro[1])) left.add(n.index); else if (lurking === bro[1]) lurking = undefined; } continue; }
            if (extra >= ENOUGH && !all) return;
            const n = sdk.getNearbyNpcs().filter(n => !left.has(n.index) && n.id >= 2031 && n.id <= 2037 && n.hp !== 0 && n.distance <= 2 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (!n) return;
            await wield(main); if (await kill(n.index, n.name)) extra += n.combatLevel; else left.add(n.index);
        }
    }
    /** Through one door, by its place on the map. False if it is locked. */
    async function pass(halves: [Pt, Pt], gone: () => boolean): Promise<boolean> {
        for (let i = 0; i < 15 && !gone(); i++) {
            await care([]);
            const near = (await sdk.scanNearbyLocs(20)).filter(l => halves.some(p => p.x === l.x && p.z === l.z) && /door/i.test(l.name));
            const door = near.find(l => l.optionsWithIndex.some(o => /open/i.test(o.text)));
            if (!door) {
                if (near.length) return false;
                if (Math.hypot(me().worldX - halves[0].x, me().worldZ - halves[0].z) > 15) await q.go(halves[0], 'the far door', 1);   // the outer passages are longer than he can see
                else await sdk.waitForTicks(3);   // someone else has it open: it shuts again in a moment
                continue;
            }
            await bot.interactLoc(door, /open/i);
            await sdk.waitForCondition(s => gone() || s.interface.isOpen, 5_000).catch(() => {});
            const page = sdk.getState()!.interface;
            if (page.isOpen && page.models?.length) {
                const right = answer(page.options.flatMap(o => o.modelId ?? [])), pick = page.options.find(o => o.modelId === right);
                if (right === undefined || !pick) throw new Error(`a puzzle I can't read: ${JSON.stringify(page).slice(0, 400)}`);
                const since = now(); await sdk.clickInterfaceOption(pick); await sdk.waitForTicks(2); say(`puzzle: ${q.last()}`);
                if (!heard(/grind open/i, since)) await visitors(true);   // being hit closes the puzzle, so whatever is at him goes first
            }
        }
        if (!gone()) throw new Error(`a door won't open at ${q.h.pos()}: ${q.last()}`);
        return true;
    }
    async function toChest() {
        const locked = new Set<string>(), here = () => roomAt({ x: me().worldX, z: me().worldZ });
        for (let i = 0; i < 20 && here() !== CHEST; i++) {
            const room = here(); if (!room) throw new Error(`lost in a passage at ${q.h.pos()}`);
            const d = nextDoor(room, locked); if (!d) throw new Error(`no way to the chest from room ${room}, locked: ${[...locked]}`);
            if (!await pass(doorAt(room, d.side), () => here() !== room)) { locked.add(d.letter); console.log(`door ${d.letter} is locked`); continue; }
            await visitors();
            await pass(doorAt(d.to, d.far), () => here() === d.to); say(`through ${d.letter} into room ${d.to}`);
            await visitors();
        }
        for (const v of sdk.getInventory().filter(i => i.name === 'Vial')) await sdk.sendDropItem(v.slot);
        await sdk.waitForTicks(2);
        for (let i = 0; i < 9 && q.h.freeSlots() < 8 && count(SHARK) > 2; i++) { const had = count(SHARK); await sdk.sendDropItem(slot(SHARK)!.slot); await sdk.waitForCondition(() => count(SHARK) < had, 2_000).catch(() => {}); }   // seven rolls, and what does not fit is gone
        const loot = () => sdk.getInventory().map(i => `${i.name} x${i.count}`), before = new Set(loot());
        const paid = () => loot().some(l => !before.has(l)), since = now();
        for (let i = 0; i < 8 && !paid() && !heard(/chest is empty/i, since); i++) {   // it opens and shuts for everyone down here
            await q.eat(60);
            const c = (await sdk.scanNearbyLocs(12)).find(l => l.id === 6774 || l.id === 6775); if (!c) { await sdk.waitForTicks(2); continue; }
            await sdk.sendInteractLoc(c.x, c.z, c.id, 1); await sdk.waitForCondition(s => c.id === 6775 ? paid() : s.nearbyLocs.some(l => l.id === 6775), 6_000).catch(() => {});
        }
        await sdk.waitForTicks(1);
        const got = loot().filter(l => !before.has(l)).join(', '); say(got ? `CHEST: ${got}` : `NOTHING in the chest: ${q.last()}`);   // barrows.sh counts the lines with CHEST:
    }

    const BANK = { x: 3185, z: 3436 }, runs = only ? 1 : Number(process.env.RUNS ?? 1);
    for (let run = 1; run <= runs; run++) {
        extra = 0; lurking = undefined; if (runs > 1) console.log(`=== run ${run} of ${runs} ===`);
        await bot.closeInterface(); if (below()) throw new Error(`already in the crypts at ${q.h.pos()}`);
        await q.go(BANK, 'the bank', 3); await q.strip(); await wardrobe(); await q.dress(main === WHIP ? [helm, ...MELEE] : MELEE);
        await q.pack(BANK, [[SPADE, 1], [LAW, 3], [AIR, 30], [FIRE, 5], ...HOLY.map((id): [number, number] => [id, 1]), ...potions(HOLY.length > 4 ? 6 : 8, owned.get(141) ?? 0, owned.get(143) ?? 0), [SHARK, 6]], [[AIR, main === WHIP ? 300 : 420], [BLOOD, main === WHIP ? 60 : 85], ...(main === WHIP ? [[SUPER_ATTACK[0]!, 1]] : [[ARROWS.find(a => (owned.get(a) ?? 0) >= 150) ?? 886, 250]]) as [number, number][]]);
        for (const a of ARROWS) if (held(a)) await wield(a);
        if (main === WHIP && !SUPER_ATTACK.some(held) && (await bot.openBank()).success) { const it = sdk.getBankItems().find(i => i.id === SUPER_ATTACK[2]); if (it) await bot.withdrawItem(it, 1); await bot.closeBank(); }
        let hidden: string | undefined; const tally: string[] = [];
        try {
            const full = () => points() >= sdk.getSkill('Prayer')!.baseLevel;
            if (!full()) { await q.go({ x: 3254, z: 3484 }, 'Varrock church', 2); await q.use(409, 'the altar', full); }
            await morytania(bot, sdk).cross(true); say('over the river');
            for (const [x, z] of [[3520, 3514], [3525, 3484], [3523, 3441], [3574, 3453], [3570, 3442], [3527, 3424], [3498, 3390], [3499, 3379]] as const) { await q.eat(); await q.go({ x, z }, 'the way to the boat', 4); }
            const boat = (await sdk.scanNearbyLocs(10)).find(l => /boat/i.test(l.name)); if (!boat) throw new Error('no boat');
            await bot.interactLoc(boat, /board/i); await q.listen(() => me().worldZ < 3330, [/yes/i, /mort/i]); await sdk.waitForTicks(3);
            for (const [x, z] of [[3535, 3280], [3544, 3299], [3565, 3312]] as const) await q.go({ x, z }, 'the hills', 3);
            say('at the hills');
            for (const name of only ?? Object.keys(BROTHERS)) {
                let r = await crypt(name);
                if (r === 'lost') { if (below()) await out(name); r = await crypt(name); }
                tally.push(`${name}: ${r}`); if (r === 'tunnel') hidden = name;
                await out(name);
            }
            if (!only) { if (!hidden) throw new Error('no sarcophagus hides the tunnel'); const r = await crypt(hidden, true); if (r !== 'tunnel') throw new Error(`not in the tunnels, ${hidden}: ${r}, at ${q.h.pos()}: ${q.last()}`); say('in the tunnels'); lurking = BROTHERS[hidden]; await wear(MELEE); await toChest(); }
        } finally {
            console.log(`BROTHERS ${tally.join(', ') || 'none'}`);
            if (!q.dead() && me().worldX > 3400) await q.tele('varrock');   // he never stays out there
        }
        say(`RUN DONE ${q.h.pos()}`);
    }
}, { timeout: Number(process.env.RUNS ?? 1) * 30 * 60_000 });
if (import.meta.main) await main();
