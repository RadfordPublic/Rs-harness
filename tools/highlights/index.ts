import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { loadProgress, saveProgress } from '../../bots/shared/progress';
import type { Trip } from '../../bots/shared/trip';
import { economy } from './economy';
import { diff, type Event } from './events';
import { fact, fallback, PERSONAS } from './personas';
import { ABOUT, FOOT, HEAD, TOP } from './public';
import { objNames, readBots, type Bot } from './save';

// Builds highlights/reel.html: sam's hunt for the whip, his recorded trips, the bots' economy, and what each bot achieved since
// you last looked. Run by highlights.ps1 / .sh.
const DIR = `${import.meta.dir}/../../highlights`, STATE = `${DIR}/state.json`, BOTS = `${import.meta.dir}/../../rs-sdk/bots`;
mkdirSync(DIR, { recursive: true });
type Episode = { at: string; since: string | null; events: Event[] };
const state = loadProgress(STATE, { at: null as string | null, bots: {} as Record<string, Bot>, episodes: [] as Episode[] });

const bots = readBots(), at = new Date().toISOString();
const publicFile = process.argv[2] === '--public' ? process.argv[3] : undefined;
if (process.argv.length > 2 && !publicFile) throw new Error('usage: index.ts [--public <index.html>]');
// Publishing doesn't use up your next episode.
const events = publicFile ? diff({}, bots).filter(e => e.kind === 'career') : diff(state.bots, bots);
if (!publicFile && events.length) {
    state.episodes = [{ at, since: state.at, events }, ...state.episodes].slice(0, 50);
    state.at = at; state.bots = bots;
    saveProgress(STATE, state);
}

const persona = (b: string) => PERSONAS[b] ?? fallback(b);
// On the website a bot goes by its channel: its name is also its login.
const id = (b: string) => (publicFile ? persona(b).channel : b);
const eco = await economy(objNames()), sam = bots.sam!;
const { trips } = loadProgress(`${BOTS}/sam/trips_progress.json`, { trips: [] as Trip[] });
const moments = publicFile ? events : state.episodes[0]?.events ?? [];
const data = {
    pub: !!publicFile, live: publicFile ? undefined : 'http://localhost:3000/?follow=', checked: at, since: publicFile ? undefined : state.episodes[0]?.since,
    hunt: { slayer: sam.levels.Slayer, xp: sam.xp.Slayer, quest: sam.quests.includes('Priest in Peril'), whip: !!sam.rares['Abyssal whip'] },
    // Finished trips first, newest of each.
    trips: trips.filter(t => t.notes.length > 3 && t.path.length > 1).sort((a, b) => Number(/^Task fin/.test(b.outcome)) - Number(/^Task fin/.test(a.outcome))).slice(0, publicFile ? 3 : 6),
    eco: { ...eco, flows: eco.flows.map(f => ({ ...f, seller: id(f.seller), buyer: id(f.buyer) })) },
    moments: moments.map(e => ({ bot: id(e.bot), title: persona(e.bot).lines[e.kind](e)[0], says: persona(e.bot).lines[e.kind](e)[1], fact: fact(e) })),
    cast: Object.entries(bots).map(([bot, b]) => {
        const { lines: _, ...p } = persona(bot);
        return { bot: id(bot), ...p, maxed: Object.values(b.levels).filter(l => l === 99).length, quests: b.quests.length, coins: b.coins, counts: b.counts };
    }),
};
let page = readFileSync(`${import.meta.dir}/page.html`, 'utf8');
if (publicFile) page = page.replace(/<!--HEAD-->.*<!--\/HEAD-->/s, () => HEAD).replace('<!--TOP-->', () => TOP).replace('<!--ABOUT-->', () => ABOUT).replace('<!--FOOT-->', () => FOOT);
writeFileSync(publicFile ?? `${DIR}/reel.html`, page.replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c')));
console.log(publicFile ? `Wrote ${publicFile}` : events.length ? `${events.length} new achievements since last time` : 'No new achievements since last time.');
for (const m of data.moments) console.log(`  ${m.bot}: ${m.fact}`);
