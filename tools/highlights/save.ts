import { Database } from 'bun:sqlite';
import { existsSync, readFileSync } from 'fs';
import { readKills } from './kills';

// Reads what each bot has really achieved out of the server's own saves (read-only). Nothing here is self-reported by scripts
// except the kill counters, which come from the bots' progress files.
const ROOT = `${import.meta.dir}/../..`, SERVER = `${ROOT}/rs-sdk/server`, SCRIPTS = `${SERVER}/content/scripts`;

export const SKILLS = ['Attack', 'Defence', 'Strength', 'Hitpoints', 'Ranged', 'Prayer', 'Magic', 'Cooking', 'Woodcutting', 'Fletching', 'Fishing',
    'Firemaking', 'Crafting', 'Smithing', 'Mining', 'Herblore', 'Agility', 'Thieving', 'Slayer', '', 'Runecraft'];
export const RARE = /^(abyssal whip|granite (maul|legs)|shield (left|right) half|dragon (med helm|chainbody|platelegs|plateskirt|spear)|half of a key|crystal key|clue scroll|casket|.*(party|h'ween) .*|santa hat|gilded .*|.* \([gt]\)|ranger boots|robin hood hat|dragonstone|mystic .*)$/i;

export type Bot = { xp: Record<string, number>; levels: Record<string, number>; quests: string[]; started?: string[]; points?: number; rares: Record<string, number>; coins: number; counts: Record<string, number>; bank?: [item: number, count: number][]; inv?: Slot[]; worn?: Slot[] };
export type Slot = [slot: number, item: number, count: number];

const varpIds = () => new Map([...readFileSync(`${SERVER}/content/pack/varp.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)].map(m => [m[2]!, Number(m[1])]));

/** Every quest in the journal's order, and how to tell it is started or done: some counters are a few bits of a shared one.
 *  Shield of Arrav is in here twice, once for each gang. */
export function questList() {
    const ids = varpIds();
    const text = (f: string) => readFileSync(`${SCRIPTS}/${f}`, 'utf8'), all = (glob: string) => [...new Bun.Glob(glob).scanSync(SCRIPTS)].map(text).join('\n');
    const consts = new Map([...`${all('quests/**/*.constant')}\n${text('general/configs/quest.constant')}`.matchAll(/^\^(\w+) = (\d+)/gm)].map(m => [m[1]!, Number(m[2])]));
    const bits = new Map([...all('quests/**/*.varbit').matchAll(/^\[(\w+)\]\r?\nbasevar=(\w+)\r?\nstartbit=(\d+)\r?\nendbit=(\d+)/gm)].map(m => [m[1]!, { base: m[2]!, from: Number(m[3]), to: Number(m[4]) }]));
    const journal = new Map([...text('player/interfaces/questlist.if').matchAll(/^\[(\w+)\]\r?\n(?:(?!\[).*\r?\n)*?y=(\d+)\r?\n(?:(?!\[).*\r?\n)*?text=(.+?)\r?$/gm)].map(m => [m[1]!, { y: Number(m[2]), name: m[3]! }]));
    const members = [...journal.values()].find(l => l.name === 'MEMBERS QUESTS:')!.y;
    const quest = (id: string, value: (vars: Map<number, number>) => number, done: (v: number) => boolean) => {
        const { y, name } = journal.get(id)!;
        return { name, y, free: y < members, isDone: (vars: Map<number, number>) => done(value(vars)), isStarted: (vars: Map<number, number>) => value(vars) !== 0 };
    };
    // The game works these four out in a script of their own.
    const own: [string, string, (v: number) => boolean][] = [['cog', 'cogquest', v => (v & 15) >= consts.get('quest_cog_complete')!], ['itexam', 'itexamlevel', v => (v & 15) >= consts.get('itexam_complete')!],
        ['elemental_workshop', 'elemental_workshop_bits', v => !!(v >>> consts.get('elemental_workshop_complete')! & 1)], ['favour', 'onesmallfavour', v => v >= consts.get('favour_complete')!]];
    return [...own.map(([id, varp, done]) => quest(id, vars => vars.get(ids.get(varp)!) ?? 0, done)), ...[...text('general/scripts/quests.rs2').matchAll(/send_quest_progress_colour\(questlist:(\w+), %(\w+), \^(\w+)\)/g)].flatMap(m => {
        const bit = bits.get(m[2]!), varp = ids.get(bit?.base ?? m[2]!), done = consts.get(m[3]!);
        if (varp === undefined || !done) return [];
        const progress = (v: number) => (bit ? (v >>> bit.from) & (2 ** (bit.to - bit.from + 1) - 1) : v);
        return [quest(m[1]!, vars => progress(vars.get(varp) ?? 0), v => v >= done)];
    })].sort((a, b) => a.y - b.y);
}

/** What the game says each item is worth: 1 where it says nothing, as for coins. */
export function objCosts() {
    const costs = new Map<string, number>();
    for (const f of new Bun.Glob('**/*.obj').scanSync(SCRIPTS))
        for (const m of readFileSync(`${SCRIPTS}/${f}`, 'utf8').matchAll(/^\[(\w+)\]\r?\n(?:(?!\[).*\r?\n)*?cost=(\d+)/gm)) costs.set(m[1]!, Number(m[2]));
    return new Map([...readFileSync(`${SERVER}/content/pack/obj.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)].map(m => [Number(m[1]), costs.get(m[2]!) ?? 1]));
}

/** An item's id by its config name (dragonhide_black) or the name in the game (the lowest id wins, so never a bank note). */
export function objIds(names: Map<number, string>) {
    const ids = new Map([...names].toReversed().map(([id, name]) => [name, id]));
    for (const m of readFileSync(`${SERVER}/content/pack/obj.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)) if (!ids.has(m[2]!)) ids.set(m[2]!, Number(m[1]));
    return ids;
}

export function objNames() {
    const names = new Map<string, string>();
    for (const f of new Bun.Glob('**/*.obj').scanSync(SCRIPTS))
        for (const m of readFileSync(`${SCRIPTS}/${f}`, 'utf8').matchAll(/^\[(\w+)\]\r?\n(?:(?!\[).*\r?\n)*?name=(.+?)\r?$/gm)) names.set(m[1]!, m[2]!);
    return new Map([...readFileSync(`${SERVER}/content/pack/obj.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)].map(m => [Number(m[1]), names.get(m[2]!) ?? '']));
}

// Same curve as rs-sdk/server/engine/src/engine/entity/Player.ts (xp is stored x10).
export function level(xp: number) {
    let acc = 0, l = 1;
    while (l < 99) { acc += Math.floor(l + 2 ** (l / 10) * 300); if (xp < Math.floor(acc / 4) * 10) break; l++; }
    return l;
}

const INV = 93, WORN = 94, BANK = 95;   // content/pack/inv.pack

// Layout: rs-sdk/server/engine/src/engine/entity/PlayerLoading.ts. Bails out on a version it wasn't written for.
export function decode(b: Buffer) {
    let p = 0;
    const g1 = () => b[p++]!, g2 = () => { p += 2; return b.readUInt16BE(p - 2); }, g4 = () => { p += 4; return b.readInt32BE(p - 4); };
    const varint = () => { let x = g1(), r = 0; while (x & 128) { r = (r | (x & 127)) << 7; x = g1(); } return (r | x) >>> 0; };
    g2(); const version = g2();
    if (version !== 10) throw new Error(`save version ${version}: check PlayerLoading.ts, then update tools/highlights/save.ts`);
    p += 2 + 2 + 1 + 7 + 5 + 1 + 2 + 4;
    const stats = Array.from({ length: 21 }, () => { const xp = g4(); g1(); return xp; });
    const vars = new Map<number, number>();
    for (let n = g2(); n > 0; n--) { const id = g2(); vars.set(id, varint()); }
    const items = new Map<number, number>(), bank: [number, number][] = [], inv: Slot[] = [], worn: Slot[] = [];
    for (let n = g1(); n > 0; n--) {
        const type = g2();
        for (let slots = g2(), slot = 0; slot < slots; slot++) {
            const id = g2() - 1;
            if (id === -1) continue;
            let count = g1(); if (count === 255) count = g4();
            items.set(id, (items.get(id) ?? 0) + count);
            if (type === BANK) bank.push([id, count]);
            else if (type === INV) inv.push([slot, id, count]);
            else if (type === WORN) worn.push([slot, id, count]);
        }
    }
    return { stats, vars, items, bank, inv, worn };
}

/** The bots with a folder here, and any other accounts asked for by name. */
export function readBots(others: string[] = []): Record<string, Bot> {
    const db = new Database(`${SERVER}/engine/data/market.sqlite`, { readonly: true });
    const quests = questList(), points = varpIds().get('qp')!, names = objNames(), kills = readKills(), out: Record<string, Bot> = {};
    for (const { owner, save } of db.query<{ owner: string; save: Uint8Array }, []>('SELECT owner, save FROM accounts').all()) {
        if (!others.includes(owner) && !existsSync(`${ROOT}/rs-sdk/bots/${owner}`)) continue;
        const s = decode(Buffer.from(save));
        // Anything it ever bid for on the exchange may be bought, so it isn't a find.
        const bought = new Set(db.query<{ item: number }, [string]>("SELECT DISTINCT item FROM offers WHERE side='buy' AND owner=?").all(owner).map(o => o.item));
        const bot: Bot = { xp: {}, levels: {}, quests: quests.filter(q => q.isDone(s.vars)).map(q => q.name), started: quests.filter(q => q.isStarted(s.vars)).map(q => q.name), points: s.vars.get(points) ?? 0, rares: {}, coins: 0, counts: Object.fromEntries(kills.filter(k => k.bot === owner).map(k => [k.monster, k.kills])), bank: s.bank, inv: s.inv, worn: s.worn };
        SKILLS.forEach((n, i) => { if (n) { bot.xp[n] = Math.floor(s.stats[i]! / 10); bot.levels[n] = level(s.stats[i]!); } });
        for (const [id, n] of s.items) {
            const name = names.get(id) ?? '';
            if (name === 'Coins') bot.coins += n;
            else if (RARE.test(name) && !bought.has(id)) bot.rares[name] = (bot.rares[name] ?? 0) + n;
        }
        out[owner] = bot;
    }
    return out;
}
