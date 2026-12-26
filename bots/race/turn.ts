import { readFileSync } from 'fs';
import { formatWorldState } from '../../sdk/formatter';
import { runScript } from '../../sdk/runner';
import { saveProgress } from '../shared/progress';
import { lookup } from './lookup';
import { bankCoins, type Seen } from './rules';

// Runs one script a racer's model wrote (bots/<racer>/turn.tmp), for MINUTES. Started by racer.ts, in its own process so it can be stopped.
// The one rule is enforced here: the moment Thieving goes up, the turn is over.
export type Result = { coins: number; banked: number; deaths: number; stole: boolean; levels: Record<string, number>; state: string; log: string };
const DIR = `${import.meta.dir}/../${process.env.BOT_USERNAME}`, MINUTES = Number(process.env.MINUTES);
const code = readFileSync(`${DIR}/turn.tmp`, 'utf8');
let banked = Number(process.env.BANKED ?? 0), seen: Seen | undefined;

// Only the end of what a script prints is kept: one that printed without stopping used up all of the PC's memory.
let log = '';
const shown = (...a: unknown[]) => { log = `${log}${a.map(x => (typeof x === 'string' ? x : JSON.stringify(x) ?? String(x)).slice(0, 2000)).join(' ')}\n`.slice(-5000); };
console.log = console.info = console.warn = console.error = (...a: unknown[]) => { if (!/^\[|^Pathfinding init/.test(String(a[0]))) shown(...a); };

await runScript(async ({ bot, sdk }) => {
    const coins = () => sdk.getInventory().filter(i => /^coins$/i.test(i.name)).reduce((n, i) => n + i.count, 0), steal = () => sdk.getSkill('Thieving')?.experience ?? 0;
    const xp = steal(); let life = sdk.getState()!.player!.lifeId, deaths = 0;
    const say = sdk.sendSay.bind(sdk);
    sdk.sendSay = async m => { if (m.trim().startsWith(':')) throw new Error('no server commands'); return say(m); };
    const report = () => {
        const s = sdk.getState()!;
        saveProgress(`${DIR}/turn_progress.json`, { coins: banked + coins(), banked, deaths, stole: steal() > xp, levels: Object.fromEntries(s.skills.map(k => [k.name, k.baseLevel])), state: formatWorldState(s).slice(0, 9000), log } satisfies Result);
    };
    const end = (why: string) => { console.log(why); report(); process.exit(0); };
    let beats = 0;
    setInterval(() => {
        if (++beats % 10 === 0) process.stdout.write('.');   // racer.ts stops a script that goes quiet: it's stuck
        if (beats % 50 === 0) report();
        if (process.memoryUsage().rss > 2e9) end('Stopped: the script used too much memory.');
        const s = sdk.getState();
        if (!s?.player) return;
        if (s.interface.interfaceId === 5292) banked = (seen = bankCoins(sdk.getBankItems(), coins(), seen))?.banked ?? banked;   // 5292: the bank window
        if (s.player.lifeId !== life) { life = s.player.lifeId; deaths++; console.log('You died.'); }
        if (steal() > xp) end('RULE BROKEN: that was stealing. The turn is over.');
    }, 300);
    setTimeout(() => end('Time is up for this turn.'), MINUTES * 60_000);
    const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(`async function main() {\n${code}\n}`);
    try { const r = await new Function('bot', 'sdk', 'lookup', 'sleep', `${js}\nreturn main();`)(bot, sdk, lookup, Bun.sleep); if (r !== undefined) console.log('returned:', JSON.stringify(r)?.slice(0, 1500)); }
    catch (e: any) { console.log(`Error: ${e?.message ?? e}`); }
    await Bun.sleep(1_500);   // let the bank and the coins settle
    end('The script finished.');
}, { printState: false });
