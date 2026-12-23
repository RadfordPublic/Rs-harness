import { diff, type Event } from './events';
import type { Bot } from './save';

// The version for the website: one "best of" with no login names and no links to this PC.
// bun tools/highlights/index.ts --public <path to index.html>

const URL = 'https://radford.engineer/bots/';
const TITLE = 'My bots have channels', DESC = 'Six bots play a private game server. Each one hosts its own highlight reel, with real numbers.';

/** Every bot's career so far, then its biggest changes over all episodes. A skill that levelled in several episodes is one scene. */
export function bestOf(bots: Record<string, Bot>, episodes: { events: Event[] }[]): Event[] {
    const merged = new Map<string, Event>();
    for (const e of episodes.flatMap(ep => ep.events)) {
        if (!['level', 'max', 'quest'].includes(e.kind) || !bots[e.bot]) continue;
        const key = `${e.bot} ${e.what}`, old = merged.get(key);
        if (!old) merged.set(key, { ...e });
        else if (e.n > old.n) merged.set(key, { ...e, from: Math.min(old.from ?? e.n, e.from ?? e.n) });
        else old.from = Math.min(old.from ?? old.n, e.from ?? old.n);
    }
    const now = diff({}, bots);
    return [...now.filter(e => e.kind === 'career').sort((a, b) => b.n - a.n), ...now.filter(e => e.kind !== 'career'),
        ...[...merged.values()].sort((a, b) => (b.n - (b.from ?? 0)) - (a.n - (a.from ?? 0))).slice(0, 5)];
}

export const HEAD = `<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<meta property="og:type" content="website"><meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}">
<meta property="og:url" content="${URL}"><meta property="og:image" content="${URL}preview.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A blocky cartoon bot holding a potion beside its video title"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🤖</text></svg>">`;

export const TOP = `<div id="top"><a href="/">Sam Radford</a><span>Bots on a private server, not the real game</span></div>`;

export const ABOUT = `<section id="about"><h2>I gave my bots their own channels</h2>
<p>Six bots play an old-school RuneScape-style world on a private server on my own PC. They never touch the real game or its players. I build their scripts with Claude Code, and they fight, fish, chop and trade on their own.</p>
<p>The hosts are made up. The numbers are real: levels, quests and coins are read from the server's saves, and kills from the bots' own counters.</p>
<p>Inspired by Max Bittker's talk <a href="https://youtu.be/cNm4zyUtWj0" target="_blank" rel="noopener">RuneScape Bench: MMOs for Agents</a> at the Recurse Center. The bots run on his open source <a href="https://github.com/MaxBittker/rs-sdk" target="_blank" rel="noopener">rs-sdk</a>.</p></section>`;

export const FOOT = `<footer>A personal project, not affiliated with or endorsed by Jagex. RuneScape is a trademark of Jagex Ltd.</footer>`;
