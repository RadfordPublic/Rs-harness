import type { BotSDK } from '../../sdk';
import type { questing } from '../shared/quest';

// The Brimhaven Agility Arena: 25 platforms in a grid over a pit, and a flashing arrow that moves to another one every minute.
// Tagging the pillar under it gives a ticket, from the second in a row on. Needs shared/puzzle_client.ts, which is what sees the arrow.
export const TICKET = 2996;
const LOC = { down: 3617, up: 3618, rope: 3610, pillars: [3608, 3581] }, CLERK = 437, TRADER = 1055, TOADFLAX = 2998, BUY_TOADFLAX = 8382, FIRST = { x: 2761, z: 9546 }, GAP = 11, SHARK = 385;
/** Ways across that are clicked. The others (spikes, blades, pressure pads) are simply run over. */
const CLICKED = [3551, 3553, 3557, 3559, 3561, 3564, 3565, 3566, 3578, 3583];
type P = [number, number];
const key = ([a, b]: P) => a * 5 + b;
/** The plank ways are half broken and change all the time, so he goes round them. */
const SHUT = new Set(['1-6', '19-24']);
export const spot = ([a, b]: P) => ({ x: FIRST.x + GAP * a, z: FIRST.z + GAP * b });
export const platform = (x: number, z: number): P => [Math.round((x - FIRST.x) / GAP), Math.round((z - FIRST.z) / GAP)];
/** The shortest way over the grid, as the platforms to step on. */
export function route(from: P, to: P): P[] {
    const back = new Map<number, P | null>([[key(from), null]]);
    const queue = [from];
    for (const p of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as P[]) {
        const n: P = [p[0] + dx, p[1] + dz];
        if (n[0] < 0 || n[0] > 4 || n[1] < 0 || n[1] > 4 || back.has(key(n)) || SHUT.has([key(p), key(n)].sort((a, b) => a - b).join('-'))) continue;
        back.set(key(n), p); queue.push(n);
    }
    const way: P[] = [];
    for (let p: P | null = to; p && key(p) !== key(from); p = back.get(key(p)) ?? null) way.unshift(p);
    return way;
}

/** Wins what `n` toadflax cost (three tickets each), and buys them at the hut on top. */
export async function toadflax(sdk: BotSDK, q: ReturnType<typeof questing>, n: number) {
    const { me } = q, of = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0), need = () => 3 * (n - of(TOADFLAX));
    const arrow = () => (sdk.getState() as any).arrow as { x: number; z: number } | null, up = () => me().level === 3, here = () => platform(me().worldX, me().worldZ), below = () => me().worldZ > 9000;
    const end = Date.now() + 60 * 60_000;
    /** One platform nearer to `to`. True once he stands on it. */
    async function step(to: P) {
        if (q.dead()) throw new Error('DIED in the arena');
        await q.eat(50);
        if (!up()) { await q.use(LOC.rope, 'a rope back up', up); return false; }
        const start = here(), next = route(start, to)[0];
        if (!next) return true;
        const from = spot(start), over = spot(next), ns = from.x === over.x;
        const between = (l: { x: number; z: number }) => ns ? Math.abs(l.x - from.x) <= 3 && (l.z - from.z) * (l.z - over.z) < 0 : Math.abs(l.z - from.z) <= 3 && (l.x - from.x) * (l.x - over.x) < 0;
        const way = (await sdk.scanNearbyLocs(12)).filter(l => CLICKED.includes(l.id) && between(l)).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
        const act = () => way && key(here()) === key(start) ? sdk.sendInteractLoc(way.x, way.z, way.id, 1) : sdk.sendWalk(over.x + (ns ? 0 : from.x < over.x ? -2 : 2), over.z + (ns ? from.z < over.z ? -2 : 2 : 0), true);
        const there = () => !up() || key(here()) === key(next) && Math.max(Math.abs(me().worldX - over.x), Math.abs(me().worldZ - over.z)) <= 3;
        // The traps cancel a walk and a blade that is up refuses it, so he asks again as soon as he stands still.
        for (let i = 0, still = 9, at = ''; i < 25 && !there(); i++) {
            const now = `${me().worldX},${me().worldZ}`; still = now === at ? still + 1 : i ? 0 : still; at = now;
            if (still >= 2) { still = 0; await act(); }
            await sdk.waitForTicks(1);
        }
        await sdk.waitForTicks(1);
        if (up() && key(here()) === key(start)) console.log(`no way from ${start} to ${next}: ${q.last()}`);
        return false;
    }
    if (need() > of(TICKET)) {
        if (!below()) {
            await q.go({ x: 2809, z: 3191 }, "Cap'n Izzy", 2); await q.talk(CLERK, "Cap'n Izzy", [/like to use the agility arena/i, /here's 200 coins/i]);
            await q.use(LOC.down, 'the arena ladder', up);
        }
        while (of(TICKET) < need() && Date.now() < end) {
            const goal = arrow(); if (!goal) { await sdk.waitForTicks(2); continue; }
            const to = platform(goal.x, goal.z); if (!await step(to)) continue;
            const had = of(TICKET), l = (await sdk.scanNearbyLocs(6)).find(l => LOC.pillars.includes(l.id));
            if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1);
            await sdk.waitForTicks(4); if (sdk.getState()!.dialog.isOpen) await q.h.chat();
            console.log(`pillar ${to}: ${of(TICKET)} tickets${of(TICKET) > had ? '' : ` (${q.last()})`}`);
            await sdk.waitForCondition(() => arrow()?.x !== goal.x || arrow()?.z !== goal.z, 65_000).catch(() => {});
        }
        if (of(TICKET) < need()) throw new Error(`only ${of(TICKET)} tickets`);
    }
    if (below()) { while (!await step([4, 4])) if (Date.now() > end) throw new Error('no way out of the arena'); await q.use(LOC.up, 'the ladder out', () => !below()); }
    await q.go({ x: 2810, z: 3191 }, 'the ticket trader', 2);
    for (let i = 0; i < 6 && of(TOADFLAX) < n; i++) {
        const t = sdk.getNearbyNpcs().find(x => x.id === TRADER); if (t) await sdk.sendInteractNpc(t.index, 3);
        await sdk.waitForTicks(4); const had = of(TOADFLAX); await sdk.sendClickComponent(BUY_TOADFLAX); await sdk.waitForCondition(() => of(TOADFLAX) > had, 4_000).catch(() => {});
    }
    await sdk.sendCloseModal(); await sdk.waitForTicks(1);
    if (of(TOADFLAX) < n) throw new Error(`the trader keeps his toadflax: ${q.last()}`);
}
