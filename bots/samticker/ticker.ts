import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';
import { loadProgress, saveProgress } from '../shared/progress';
import { filler, headlines, type Report, type Row } from './market';

// The market reporter: never leaves the Grand Exchange at Varrock west bank, never trades. Every EVERY minutes it looks at
// the market, says the news in public chat and files a report for the highlights page.
//   bun --env-file=bots/samticker/bot.env bots/samticker/ticker.ts     (ticker_loop.sh keeps it going)
const DESK = { x: 3181, z: 3444 };
const EVERY = Number(process.env.EVERY ?? 10), FILE = `${import.meta.dir}/market_progress.json`;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    await bot.skipTutorial().catch(() => {});
    const away = () => { const p = sdk.getState()!.player!; return p.level !== 0 || Math.max(Math.abs(p.worldX - DESK.x), Math.abs(p.worldZ - DESK.z)) > 2; };
    const saved = loadProgress(FILE, { reports: [] as Report[] });

    for (let n = 0; n < 24; n++) {
        for (let i = 0; i < 12 && away(); i++) await h.walk(DESK, 'the exchange', 1);
        if (away()) throw new Error(`stuck: not at the exchange but at ${h.pos()}`);
        // What is on the shelf now, plus what traded this week.
        const [selling, traded] = await Promise.all([sdk.getMarketItems('', { sort: 'sellRecent', limit: 100 }), sdk.getMarketItems('', { sort: 'volume', limit: 100 })]);
        const rows: Row[] = [...new Map([...selling.items, ...traded.items].map(i => [i.id, i])).values()]
            .map(i => ({ name: i.name, stock: i.sellQuantity, ask: i.ask, last: i.lastPrice, sold7d: i.volume, shop: i.basePrice }));
        const news = headlines(saved.reports[0]?.rows ?? null, rows);
        const lines = news.length ? news.slice(0, 3) : [filler(rows, n)];
        saved.reports = [{ at: new Date().toISOString(), rows, headlines: lines }, ...saved.reports].slice(0, 300);
        saveProgress(FILE, saved);
        for (const l of lines) { console.log(`news: ${l}`); await sdk.say(l); await sdk.waitForTicks(8); }
        // Small steps in between keep it from being logged out for idling.
        for (let m = 0; m < EVERY; m++) {
            await new Promise(r => setTimeout(r, 60_000));
            await bot.walkTo(DESK.x, DESK.z + (m % 2), 0);
        }
    }
    console.log('done: 24 reports');
}, { timeout: 26 * EVERY * 60_000 });
