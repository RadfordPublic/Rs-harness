import type { Bot } from './save';

export type Event = { bot: string; kind: 'max' | 'level' | 'quest' | 'rare' | 'coins' | 'kills' | 'grind' | 'career'; what: string; n: number; from?: number };

const COIN_MARKS = [100e3, 1e6, 5e6, 10e6, 25e6, 50e6, 100e6];
const ORDER: Event['kind'][] = ['rare', 'max', 'quest', 'level', 'coins', 'kills', 'grind', 'career'];

/** What really changed between two reads of the saves, best first. A bot with no earlier read gets a "career" scene. */
export function diff(before: Record<string, Bot>, now: Record<string, Bot>): Event[] {
    const out: Event[] = [];
    for (const [bot, b] of Object.entries(now)) {
        const a = before[bot];
        if (!a) {
            const maxed = Object.values(b.levels).filter(l => l === 99).length;
            const top = Object.entries(b.counts).sort((x, y) => y[1] - x[1])[0];
            const [what, n] = top && maxed < 10 ? top : ['skills at 99', maxed];
            if (n) out.push({ bot, kind: 'career', what, n });
            for (const [r, c] of Object.entries(b.rares)) if (/^(dragon|shield|abyssal|granite)/i.test(r)) out.push({ bot, kind: 'rare', what: r, n: c });
            continue;
        }
        for (const [s, l] of Object.entries(b.levels)) if (l > (a.levels[s] ?? 1)) out.push({ bot, kind: l === 99 ? 'max' : 'level', what: s, n: l, from: a.levels[s] });
        for (const q of b.quests) if (!a.quests.includes(q)) out.push({ bot, kind: 'quest', what: q, n: 1 });
        for (const [r, c] of Object.entries(b.rares)) if (c > (a.rares[r] ?? 0)) out.push({ bot, kind: 'rare', what: r, n: c - (a.rares[r] ?? 0) });
        const mark = COIN_MARKS.filter(m => a.coins < m && b.coins >= m).pop();
        if (mark) out.push({ bot, kind: 'coins', what: 'coins', n: mark });
        for (const [k, c] of Object.entries(b.counts)) if (c > (a.counts[k] ?? 0)) out.push({ bot, kind: 'kills', what: k, n: c - (a.counts[k] ?? 0), from: a.counts[k] });
        const [skill, xp] = Object.entries(b.xp).map(([s, x]) => [s, x - (a.xp[s] ?? 0)] as const).sort((x, y) => y[1] - x[1])[0]!;
        if (xp >= 1000) out.push({ bot, kind: 'grind', what: skill, n: xp });
    }
    return out.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind) || y.n - x.n);
}
