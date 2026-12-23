import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { loadProgress, saveProgress } from '../../bots/shared/progress';
import { diff, type Event } from './events';
import { fact, fallback, PERSONAS } from './personas';
import { ABOUT, bestOf, FOOT, HEAD, TOP } from './public';
import { readBots, type Bot } from './save';

// Builds highlights/reel.html: a new episode with whatever the bots achieved since the last one. Run by highlights.ps1 / .sh.
const DIR = `${import.meta.dir}/../../highlights`, STATE = `${DIR}/state.json`;
mkdirSync(DIR, { recursive: true });
type Episode = { at: string; since: string | null; events: Event[] };
const state = loadProgress(STATE, { at: null as string | null, bots: {} as Record<string, Bot>, episodes: [] as Episode[] });

const bots = readBots(), at = new Date().toISOString();
const publicFile = process.argv[2] === '--public' ? process.argv[3] : undefined;
if (process.argv.length > 2 && !publicFile) throw new Error('usage: index.ts [--public <index.html>]');
// Publishing doesn't use up your next episode.
const events = publicFile ? bestOf(bots, state.episodes) : diff(state.bots, bots);
if (publicFile) state.episodes = [{ at, since: null, events }];
else if (events.length) {
    state.episodes = [{ at, since: state.at, events }, ...state.episodes].slice(0, 50);
    state.at = at; state.bots = bots;
    saveProgress(STATE, state);
}

const persona = (b: string) => PERSONAS[b] ?? fallback(b);
// On the website a bot is only a number: its name is also its login.
const names = Object.keys(bots), id = (b: string) => (publicFile ? String(names.indexOf(b)) : b);
const data = {
    pub: !!publicFile, live: publicFile ? undefined : 'http://localhost:3000/?follow=', fresh: events.length > 0, checked: at,
    episodes: state.episodes.map(ep => ({ ...ep, scenes: ep.events.map(e => { const [title, says] = persona(e.bot).lines[e.kind](e); return { bot: id(e.bot), kind: e.kind, title, says, fact: fact(e) }; }), events: undefined })),
    channels: Object.entries(bots).map(([bot, b]) => {
        const { lines: _, ...p } = persona(bot);
        return { bot: id(bot), ...p, maxed: Object.values(b.levels).filter(l => l === 99).length, total: Object.values(b.levels).reduce((t, l) => t + l, 0), quests: b.quests.length, coins: b.coins, counts: b.counts };
    }),
};
let page = readFileSync(`${import.meta.dir}/reel.html`, 'utf8');
if (publicFile) page = page.replace(/<!--HEAD-->.*<!--\/HEAD-->/s, () => HEAD).replace('<!--TOP-->', () => TOP).replace('<!--ABOUT-->', () => ABOUT).replace('<!--FOOT-->', () => FOOT);
writeFileSync(publicFile ?? `${DIR}/reel.html`, page.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c')));
if (publicFile) console.log(`Wrote ${publicFile}`);
else console.log(events.length ? `Episode ${state.episodes.length}: ${events.length} highlights` : 'Nothing new since the last episode; replaying it.');
for (const s of data.episodes[0]?.scenes ?? []) console.log(`  ${s.bot}: ${s.fact}`);
