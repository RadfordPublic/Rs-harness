// The version for the website: the same page with no login names and no links to this PC.
// bun tools/highlights/index.ts --public <path to index.html>

const URL = 'https://radford.engineer/bots/';
const TITLE = 'Can a bot get the abyssal whip?', DESC = 'Bots on a private game server, one very rare drop, and a market they run themselves. Watch a real trip, decision by decision.';

export const HEAD = `<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<meta property="og:type" content="website"><meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}">
<meta property="og:url" content="${URL}"><meta property="og:image" content="${URL}preview.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Can a bot get the abyssal whip? A progress trail showing the bot at Slayer 49"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🤖</text></svg>">`;

export const TOP = `<div id="top"><a href="/">Sam Radford</a><span>Bots on a private server, not the real game</span></div>`;

export const ABOUT = `<section id="about"><h2>What this is</h2>
<p>My bots play an old-school RuneScape-style world on a private server on my own PC. They never touch the real game or its players. I build their scripts with Claude Code, and they fight, fish, chop and trade on their own.</p>
<p>The personalities are made up. The rest is real: levels come from the server's saves, trades from its exchange, and every trip was recorded while the bot played it.</p>
<p>Inspired by Max Bittker's talk <a href="https://youtu.be/cNm4zyUtWj0" target="_blank" rel="noopener">RuneScape Bench: MMOs for Agents</a> at the Recurse Center. The bots run on his open source <a href="https://github.com/MaxBittker/rs-sdk" target="_blank" rel="noopener">rs-sdk</a>.</p></section>`;

export const FOOT = `<footer>A personal project, not affiliated with or endorsed by Jagex. RuneScape is a trademark of Jagex Ltd.</footer>`;
