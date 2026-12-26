/** The longest one script may run, in minutes. Its model can't step in before it ends. */
export const LONGEST = 20;
export type Pick = { job: string; reason: string; notes: string; code: string; minutes: number };
export const text = (s: unknown, n: number) => String(s ?? '').replace(/[^\x20-\x7e\n]/g, '').trim().slice(0, n);

/** The model's answer, trimmed to size. Empty code runs the last script again. */
export function clean(raw: any): Pick | undefined {
    if (!raw || typeof raw.code !== 'string' || raw.code.length > 20_000) return;
    return { job: text(raw.job, 60).replace(/\n/g, ' ') || 'something', reason: text(raw.reason, 300).replace(/\n/g, ' '), notes: text(raw.notes, 4000), code: raw.code.trim(), minutes: Math.min(LONGEST, Math.max(2, Number(raw.minutes) || 10)) };
}

/** Why a script may not run, or undefined. The game is all it needs: nothing on this PC, no network, no server commands.
 *  shortcut: a word filter, not a real sandbox. Fine for the user's own Claude; run it in a container before taking code from anyone else. */
export function refuse(code: string): string | undefined {
    const bad = /\b(import|require|process|Bun|eval|Function|globalThis|global|fetch|WebSocket|Worker|constructor|__proto__|prototype|password|disconnect|connect)\b|::/.exec(code);
    if (bad) return `"${bad[0]}" is not allowed in a script (not even in a comment or text)`;
    try { new Bun.Transpiler({ loader: 'ts' }).transformSync(`async function main() {\n${code}\n}`); } catch (e: any) { return `syntax error: ${e?.errors?.[0]?.message ?? e?.message ?? e}`; }
}

export type Seen = { banked: number; total: number };
/** Coins in the bank, read while its window is open. The list goes empty just before the window closes, so an empty one is worked out from the last total: coins only move between bag and bank. */
export function bankCoins(items: { name: string; count: number }[], carried: number, last?: Seen): Seen | undefined {
    if (!items.length) return last && { banked: Math.max(0, last.total - carried), total: last.total };
    const banked = items.find(i => /^coins$/i.test(i.name))?.count ?? 0;
    return { banked, total: banked + carried };
}

/** The turn that earned most in total. Not per hour: that picked one-minute sales, which earn nothing the second time. */
export const bestTurn = <T extends { code: string; result?: string }>(turns: T[]) => {
    const earned = (t: T) => Number(/^earned (\d+) gp/.exec(t.result ?? '')?.[1] ?? 0);
    return turns.filter(t => t.code && earned(t)).toSorted((a, b) => earned(b) - earned(a))[0];
};
