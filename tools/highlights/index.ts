import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { loadProgress, saveProgress } from '../../bots/shared/progress';
import { diff, type Event } from './events';
import { readKills, readQueen, UNIQUES } from './kills';
import { look } from './gear';
import { NEWS, QUEEN, races, TEAM, type Photo, type Post } from './news';
import { fact, fallback, FRIENDS, PERSONAS } from './personas';
import { ABOUT, FOOT, HEAD, leak, TOP } from './public';
import { objCosts, objIds, objNames, questList, RARE, readBots, SKILLS, type Bot } from './save';

// Builds highlights/reel.html, the bots' forum: updates, highscores, boss kills and a profile for each bot, plus what they
// achieved since you last looked. Run by highlights.ps1 / .sh.
const DIR = `${import.meta.dir}/../../highlights`, STATE = `${DIR}/state.json`, BOTS = `${import.meta.dir}/../../rs-sdk/bots`;
mkdirSync(DIR, { recursive: true });
type Episode = { at: string; since: string | null; events: Event[] };
const state = loadProgress(STATE, { at: null as string | null, bots: {} as Record<string, Bot>, episodes: [] as Episode[] });

// The racers have their own scoreboard, so they aren't cast members.
const everyone = readBots(Object.keys(FRIENDS)), bots = Object.fromEntries(Object.entries(everyone).filter(([b]) => !b.startsWith('race') && !(b in FRIENDS))), at = new Date().toISOString();
const publicFile = process.argv[2] === '--public' ? process.argv[3] : undefined;
if (process.argv.length > 2 && !publicFile) throw new Error('usage: index.ts [--public <index.html>]');
// Publishing leaves these for you.
const events = publicFile ? [] : diff(state.bots, bots);
if (events.length) {
    state.episodes = [{ at, since: state.at, events }, ...state.episodes].slice(0, 50);
    state.at = at; state.bots = Object.fromEntries(Object.entries(bots).map(([b, { bank: _, inv: _i, worn: _w, ...rest }]) => [b, rest]));
    saveProgress(STATE, state);
}

const title = (b: string) => b[0]!.toUpperCase() + b.slice(1);
const persona = (b: string) => PERSONAS[b] ?? fallback();
const names = objNames(), costs = objCosts(), ids = objIds(names);
// The pictures come from the running game server, and are built into the page.
const picture = async (path: string) => {
    const r = await fetch(`http://localhost:8888${path}`).catch(() => null);
    if (!r?.ok) { if (publicFile) throw new Error(`no picture ${path}: is the server running (server.ps1)?`); return ''; }
    return `data:image/png;base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
};
const skills = Object.fromEntries(await Promise.all(SKILLS.filter(Boolean).map(async s => [s, await picture(`/img/skill/${s.toLowerCase()}.png`)])));
const icons: Record<string, string> = {};
type Icon = { k: string; name: string; count: number; slot?: number };
async function icon(item: number, count = 1, slot?: number): Promise<Icon> {
    const k = count > 1 ? `${item}-${count}` : `${item}`;
    icons[k] ??= await picture(`/sprite/item/${k}.png`);
    return { k, name: names.get(item) || names.get(item - 1) || '', count, slot };   // a bank note has no name: it follows its item
}
const idOf = (item: string) => { const i = ids.get(item); if (i === undefined) throw new Error(`no item called ${item}`); return i; };
/** The 40 stacks worth most. */
const bank = (b: Bot) => Promise.all((b.bank ?? []).toSorted((x, y) => y[1] * costs.get(y[0])! - x[1] * costs.get(x[0])!).slice(0, 40).map(([item, count]) => icon(item, count)));
/** Its uniques, found or not, then everything else: the rare ones first, then by what one is worth. */
async function drops(monster: string, loot: Record<string, number>) {
    const mine = (UNIQUES[monster] ?? []).map(idOf), found = new Map(Object.entries(loot).map(([name, n]) => [idOf(name), n]));
    return {
        uniques: await Promise.all(mine.map(async item => ({ ...await icon(item), count: found.get(item) ?? 0 }))),
        loot: await Promise.all([...found].filter(([item]) => !mine.includes(item)).map(([item, n]) => [item, n, (RARE.test(names.get(item)!) ? 1e9 : 0) + costs.get(item)!] as const)
            .sort((a, b) => b[2] - a[2]).map(([item, n]) => icon(item, n))),
    };
}
const wears = (b: string): string[] => existsSync(`${DIR}/cast/${b}-hello.json`) ? JSON.parse(readFileSync(`${DIR}/cast/${b}-hello.json`, 'utf8')) : [];
// In highlights/cast: <bot>-hello.jpg is the portrait from film.ts, with its head in <bot>-face.jpg and what it wears in <bot>-hello.json, <bot>.jpg an older picture from the job (shots.ts).
function photo(b: string) {
    const kind = ['-hello', ''].find(k => existsSync(`${DIR}/cast/${b}${k}.jpg`));
    if (kind === undefined) return;
    const files = [`${b}${kind}.jpg`, ...(kind ? [`${b}-face.jpg`] : [])];
    if (publicFile) for (const f of files) writeFileSync(`${dirname(publicFile)}/${f}`, readFileSync(`${DIR}/cast/${f}`));
    const [src, face] = files.map(f => publicFile ? f : `cast/${f}`);
    return { src, face, hello: kind ? wears(b) : undefined };
}
/** The post's clip from film.ts, with the still it ends on. */
function clip(id: string) {
    if (!existsSync(`${DIR}/cast/${id}.mp4`)) return;
    const files = [`${id}.mp4`, `${id}.jpg`];
    if (publicFile) for (const f of files) writeFileSync(`${dirname(publicFile)}/${f}`, readFileSync(`${DIR}/cast/${f}`));
    const [src, poster] = files.map(f => publicFile ? f : `cast/${f}`);
    return { src, poster };
}
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Melbourne' });
const fresh = (state.episodes[0]?.events ?? []).map((e, i): Post => { const [title, text] = persona(e.bot).lines[e.kind](e); return { id: `new-${i}`, at: state.episodes[0]!.at, by: e.bot, item: ids.has(e.what) ? e.what : 'Coins', title, text, facts: [fact(e)] }; });
const posts = [...(publicFile ? [] : fresh), ...NEWS, ...races(BOTS)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
const queen = readQueen();
function scene({ file, alt }: Photo) {
    if (publicFile) writeFileSync(`${dirname(publicFile)}/${file}`, readFileSync(`${DIR}/cast/${file}`));
    return { src: publicFile ? file : `cast/${file}`, alt };
}
const kills = Map.groupBy(readKills(), k => k.monster);
const data = {
    live: publicFile ? undefined : 'http://localhost:3000/?follow=', checked: day(at), skills, icons, team: { ...scene(TEAM), at: TEAM.at },
    posts: await Promise.all(posts.map(async p => ({ ...p, at: day(p.at), photo: p.photo && scene(p.photo), clip: clip(p.id), loot: await Promise.all((p.loot ?? []).map(i => icon(idOf(i)))), item: (await icon(idOf(p.item))).k }))),
    queen: { ...QUEEN, kills: queen.kills, deaths: queen.deaths, photo: scene(QUEEN.photo), ...await drops(QUEEN.monster, queen.loot) },
    kills: await Promise.all([...kills].map(async ([monster, by]) => ({
        monster, by: by.toSorted((a, b) => b.kills - a.kills).map(({ bot, kills, deaths, note }) => ({ bot, kills, deaths, note })),
        ...await drops(monster, by.reduce((all, { loot }) => { for (const [k, n] of Object.entries(loot)) all[k] = (all[k] ?? 0) + n; return all; }, {} as Record<string, number>)),
    }))),
    quests: [...new Map(questList().map(({ name, free }) => [name, { name, free }])).values()],
    cast: await Promise.all([...Object.entries(bots).sort(([a], [b]) => Number(b === 'sam') - Number(a === 'sam')), ...Object.entries(everyone).filter(([b]) => b in FRIENDS)].map(async ([bot, b]) => {
        const { lines: _, ...p } = FRIENDS[bot] ? { lines: undefined, friend: true, ...FRIENDS[bot] } : persona(bot);
        return { id: bot, name: title(bot), ...p, photo: photo(bot), xp: b.xp, levels: b.levels, quests: b.quests, started: b.started!, points: b.points!, coins: b.coins, stacks: b.bank?.length ?? 0,
            bank: await bank(b), inv: await Promise.all(b.inv!.map(([slot, item, n]) => icon(item, n, slot))), worn: await Promise.all(b.worn!.map(([slot, item, n]) => icon(item, n, slot))) };
    })),
};
let page = readFileSync(`${import.meta.dir}/page.html`, 'utf8');
if (publicFile) page = page.replace(/<!--HEAD-->.*<!--\/HEAD-->/s, () => HEAD).replace('<!--TOP-->', () => TOP).replace('<!--ABOUT-->', () => ABOUT).replace('<!--FOOT-->', () => FOOT);
page = page.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c'));
const bad = publicFile && leak(page.replace(/data:image\/png;base64,[^"]*/g, ''));
if (bad) throw new Error(`not published: the page says "${bad}"`);
writeFileSync(publicFile ?? `${DIR}/reel.html`, page);
console.log(publicFile ? `Wrote ${publicFile}` : events.length ? `${events.length} new achievements since last time` : 'No new achievements since last time.');
for (const p of publicFile ? [] : fresh) console.log(`  ${p.by}: ${p.facts[0]}`);
for (const b of Object.keys(PERSONAS)) if (bots[b] && String(look(b).worn) !== String(wears(b))) console.log(`  ${b} has better gear than in its portrait: run film.ts portraits`);
