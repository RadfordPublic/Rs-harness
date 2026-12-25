import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { loadProgress, saveProgress } from '../../bots/shared/progress';
import type { Race } from '../../bots/race/racer';
import { diff, type Event } from './events';
import { fact, fallback, PERSONAS } from './personas';
import { ABOUT, FOOT, HEAD, TOP } from './public';
import { objCosts, objNames, readBots, SKILLS, type Bot } from './save';

// Builds highlights/reel.html: the race between the models, each bot's photo, skills and bank, and what they
// achieved since you last looked. Run by highlights.ps1 / .sh.
const DIR = `${import.meta.dir}/../../highlights`, STATE = `${DIR}/state.json`, BOTS = `${import.meta.dir}/../../rs-sdk/bots`;
mkdirSync(DIR, { recursive: true });
type Episode = { at: string; since: string | null; events: Event[] };
const state = loadProgress(STATE, { at: null as string | null, bots: {} as Record<string, Bot>, episodes: [] as Episode[] });

// The racers have their own scoreboard, so they aren't cast members.
const bots = Object.fromEntries(Object.entries(readBots()).filter(([b]) => !b.startsWith('race'))), at = new Date().toISOString();
const publicFile = process.argv[2] === '--public' ? process.argv[3] : undefined;
if (process.argv.length > 2 && !publicFile) throw new Error('usage: index.ts [--public <index.html>]');
// Publishing doesn't use up your next episode.
const events = publicFile ? diff({}, bots).filter(e => e.kind === 'career' || e.what === 'Abyssal whip') : diff(state.bots, bots);
if (!publicFile && events.length) {
    state.episodes = [{ at, since: state.at, events }, ...state.episodes].slice(0, 50);
    state.at = at; state.bots = Object.fromEntries(Object.entries(bots).map(([b, { bank: _, ...rest }]) => [b, rest]));
    saveProgress(STATE, state);
}

const persona = (b: string) => PERSONAS[b] ?? fallback(b);
// On the website a bot goes by its channel: its name is also its login.
const id = (b: string) => (publicFile ? persona(b).channel : b);
const names = objNames(), costs = objCosts();
// The pictures come from the running game server, and are built into the page.
const picture = async (path: string) => {
    const r = await fetch(`http://localhost:8888${path}`).catch(() => null);
    if (!r?.ok) { if (publicFile) throw new Error(`no picture ${path}: is the server running (server.ps1)?`); return ''; }
    return `data:image/png;base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
};
const skills = Object.fromEntries(await Promise.all(SKILLS.filter(Boolean).map(async s => [s, await picture(`/img/skill/${s.toLowerCase()}.png`)])));
const icons: Record<string, string> = {};
/** The 40 stacks worth most. */
async function bank(b: Bot) {
    const top = (b.bank ?? []).toSorted((x, y) => y[1] * costs.get(y[0])! - x[1] * costs.get(x[0])!).slice(0, 40);
    return Promise.all(top.map(async ([item, count]) => { const k = count > 1 ? `${item}-${count}` : `${item}`; icons[k] ??= await picture(`/sprite/item/${k}.png`); return { k, name: names.get(item) ?? '', count }; }));
}
// Photos are picked by hand from tools/highlights/shots.ts into highlights/cast/<bot>.jpg.
function photo(b: string) {
    const from = `${DIR}/cast/${b}.jpg`;
    if (!existsSync(from)) return;
    if (!publicFile) return `cast/${b}.jpg`;
    const file = `${id(b).toLowerCase().replace(/\W+/g, '-')}.jpg`;
    writeFileSync(`${dirname(publicFile)}/${file}`, readFileSync(from));
    return file;
}
const race = ['haiku', 'sonnet', 'opus'].map(m => loadProgress<Partial<Race>>(`${BOTS}/race2${m}/race_progress.json`, {})).filter((r): r is Race => !!r.start)
    .map(r => ({ model: r.model, start: r.start, end: r.end, coins: r.coins, deaths: r.deaths, levels: r.levels, wealth: r.wealth, turns: r.turns.map(({ at, coins, job, reason, result }) => ({ at, coins, job, reason, result })) }))
    .sort((a, b) => b.coins - a.coins);
const moments = publicFile ? events : state.episodes[0]?.events ?? [];
const data = {
    pub: !!publicFile, live: publicFile ? undefined : 'http://localhost:3000/?follow=', checked: at, since: publicFile ? undefined : state.episodes[0]?.since,
    race,
    moments: moments.map(e => ({ bot: id(e.bot), title: persona(e.bot).lines[e.kind](e)[0], says: persona(e.bot).lines[e.kind](e)[1], fact: fact(e) })),
    skills, icons,
    cast: await Promise.all(Object.entries(bots).sort(([a], [b]) => Number(b === 'sam') - Number(a === 'sam')).map(async ([bot, b]) => {
        const { lines: _, ...p } = persona(bot);
        return { bot: id(bot), ...p, photo: photo(bot), levels: b.levels, bank: await bank(b), stacks: b.bank?.length ?? 0, quests: b.quests.length, coins: b.coins, counts: b.counts };
    })),
};
let page = readFileSync(`${import.meta.dir}/page.html`, 'utf8');
if (publicFile) page = page.replace(/<!--HEAD-->.*<!--\/HEAD-->/s, () => HEAD).replace('<!--TOP-->', () => TOP).replace('<!--ABOUT-->', () => ABOUT).replace('<!--FOOT-->', () => FOOT);
writeFileSync(publicFile ?? `${DIR}/reel.html`, page.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c')));
console.log(publicFile ? `Wrote ${publicFile}` : events.length ? `${events.length} new achievements since last time` : 'No new achievements since last time.');
for (const m of data.moments) console.log(`  ${m.bot}: ${m.fact}`);
