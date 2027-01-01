import { existsSync, readFileSync } from 'fs';

// What only that monster drops, by the server's own tables (barrows.enum, kalphite_queen.rs2, king_black_dragon.rs2 and so on).
export const UNIQUES: Record<string, string[]> = {
    'Barrows chests': ['ahrim', 'dharok', 'guthan', 'karil', 'torag', 'verac'].flatMap(b => ['head', 'body', 'legs', 'weapon'].map(p => `barrows_${b}_${p}`)),
    'Kalphite Queen': ['dragon_chainbody'],
    'King Black Dragons': ['dragon_med_helm'],
    'steel and iron dragons': ['dragon_platelegs', 'dragon_plateskirt'],
    'abyssal demons': ['abyssal_whip'],
};

// What each bot has killed: from its scripts' progress files, and from the log where a script keeps no file.
const BOTS = `${import.meta.dir}/../../rs-sdk/bots`;
export type Kills = { monster: string; bot: string; kills: number; deaths?: number; note?: string; loot: Record<string, number> };

// [monster, bot, progress file, the item each kill's `hides` counter means]
const FILES: [string, string, string, string?][] = [
    ['King Black Dragons', 'sam', 'sam/kbd_progress.json'],
    ['steel and iron dragons', 'sam', 'sam/steel_dragons_progress.json'],
    ['black dragons', 'sam', 'sam/black_progress.json', 'dragonhide_black'],
    ['green dragons', 'samherb', 'samherb/dragon_progress.json', 'dragonhide_green'],
    ['green dragons', 'sam', 'sam/dragon_progress.json', 'dragonhide_green'],
    ['chaos druids', 'test1', 'test1/herb/herb_progress.json'],
    ['chaos druids', 'samherb', 'samherb/herb_progress.json'],
];
// Whoever hunts abyssal demons with bots/sam/slayer.ts writes this log.
const DEMON_LOGS = [['sam', 'sam/slayer_loop.log'], ['samherb', 'samherb/slayer_loop.log']] as const;

/** Abyssal demons killed in finished trips, and what they dropped. Slayer tasks in the same log don't count. */
export function demons(log: string): Pick<Kills, 'kills' | 'loot'> {
    const loot: Record<string, number> = {};
    let kills = 0, trip: string[] = [];
    for (const line of log.split(/\r?\n/)) {
        const item = /^loot: (.+)$/.exec(line)?.[1], n = /^trip \d+ over: .*\| (\d+) abyssal demons,/.exec(line)?.[1];
        if (item) trip.push(item);
        if (n) { kills += Number(n); for (const t of trip) loot[t] = (loot[t] ?? 0) + 1; }
        if (n || /^(===|trip \d+ over)/.test(line)) trip = [];
    }
    return { kills, loot };
}

/** Barrows chests opened with bots/sam/barrows.ts, and what was in them. It logs whole stacks, so the blood runes carried for Fire Wave aren't loot. */
export function chests(log: string): Pick<Kills, 'kills' | 'loot'> {
    const loot: Record<string, number> = {}, found = [...new Map([...log.matchAll(/^\d+s CHEST: (?!nothing)(.+?) \| hp .*/gm)].map(m => [m[0].trim(), m])).values()];   // barrows.sh copies each chest into a second log
    for (const [, items] of found) for (const [, item, n] of items!.matchAll(/(?:^|, )(.+?) x(\d+)(?=, |$)/g)) if (item !== 'Blood rune') loot[item!] = (loot[item!] ?? 0) + Number(n);
    return { kills: found.length, loot };
}

/** The queen is a team kill, so she has one count. Coins are from the drills, and the arrows mostly the archers' own. */
export function teamKills(p: { kills: number; deaths: Record<string, number>; loot: Record<string, number> }) {
    return { kills: p.kills, deaths: Object.values(p.deaths).reduce((a, b) => a + b, 0), loot: Object.fromEntries(Object.entries(p.loot).filter(([k]) => !/^(coins|(rune|adamant) arrow)$/i.test(k))) };
}
export const readQueen = () => teamKills(JSON.parse(readFileSync(`${BOTS}/shared/kq_progress.json`, 'utf8')));

export function readKills(): Kills[] {
    const out: Kills[] = [];
    for (const [monster, bot, file, hide] of FILES) {
        if (!existsSync(`${BOTS}/${file}`)) continue;
        const p = JSON.parse(readFileSync(`${BOTS}/${file}`, 'utf8'));
        out.push({ monster, bot, kills: p.kills, deaths: p.deaths, note: p.steel && `${p.steel} steel, ${p.kills - p.steel} iron`, loot: p.loot ?? p.looted ?? (hide ? { [hide]: p.hides } : {}) });
    }
    for (const [bot, file] of DEMON_LOGS) {
        const d = existsSync(`${BOTS}/${file}`) && demons(readFileSync(`${BOTS}/${file}`, 'utf8'));
        if (d && d.kills) out.push({ monster: 'abyssal demons', bot, ...d });
    }
    // shortcut: counts the logs still there, so starting a run over an old log loses its chests; give barrows.ts a progress file when that matters.
    const barrows = Map.groupBy([...new Bun.Glob('*/*.log').scanSync(BOTS)], f => f.split(/[\\/]/)[0]!);
    for (const [bot, files] of barrows) {   // every log: runs get started into ones with other names
        const c = chests(files.map(f => readFileSync(`${BOTS}/${f}`, 'utf8')).join('\n'));
        if (c.kills) out.unshift({ monster: 'Barrows chests', bot, ...c });
    }
    return out;
}
