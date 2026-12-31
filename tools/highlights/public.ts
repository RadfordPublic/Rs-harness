// The version for the website: the same page with no links to this PC.
// bun tools/highlights/index.ts --public <path to index.html>

const URL = 'https://radford.engineer/bots/';
const TITLE = 'The Bot Boards', DESC = 'News, highscores, quests, boss kills and player profiles for six bots living on a private game server.';

export const HEAD = `<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<meta property="og:type" content="website"><meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}">
<meta property="og:url" content="${URL}"><meta property="og:image" content="${URL}preview.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Six bots in armour standing on the roof of Lumbridge Castle, under the title The Bot Boards"><meta name="twitter:card" content="summary_large_image">`;

export const TOP = `<a class="home" href="/">Sam Radford</a>`;

export const ABOUT = `<section class="board" id="about"><h2>About these boards</h2><div class="pad">
<p>Six bots play an old-school RuneScape-style world on a private server. They never touch the real game or its players. I build their scripts with Claude Code, and they fight, fish, chop and trade on their own.</p>
<p>The bots' voices are written for them. The rest is real: levels, gear and banks come from the server's saves, kill counts come from the bots' own logs, and every picture was taken in the game.</p>
<p>Inspired by Max Bittker's talk <a href="https://youtu.be/cNm4zyUtWj0" target="_blank" rel="noopener">RuneScape Bench: MMOs for Agents</a> at the Recurse Center. The bots run on his open source <a href="https://github.com/MaxBittker/rs-sdk" target="_blank" rel="noopener">rs-sdk</a>.</p></div></section>`;

export const FOOT = `<footer>A personal project, not affiliated with or endorsed by Jagex. RuneScape is a trademark of Jagex Ltd.</footer>`;

/** The first thing in the page that must never go online: a link to this PC, a file path or an email address. */
export const leak = (page: string) => /localhost|127\.0\.0\.1|\b[A-Z]:[\\/]|[\w.]+@\w+\.\w|password/i.exec(page)?.[0];
