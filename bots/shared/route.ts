import { initPathfinding, isTileWalkable } from '../../sdk/pathfinding';
import { CollisionType, canTravel } from '../../server/vendor/rsmod-pathfinder';

// Finds a way through places cut up by things the walking code cannot cross: rock slides, broken bridges, traps, tunnels.
export type Spot = { x: number; z: number; l: 0 | 1 };
export const spot = (x: number, z: number, l: 0 | 1 = 0): Spot => ({ x, z, l });
/** `a` and `b` are the tiles either side; `item` is used on it, otherwise it is clicked. */
export type Crossing = { id: number; x: number; z: number; a: Spot; b: Spot; item?: number; oneWay?: boolean };
export type Hop = { via: Crossing; from: Spot; to: Spot };
const key = (s: Spot) => `${s.l},${s.x},${s.z}`;
export const walkable = (s: Spot) => { initPathfinding(); return isTileWalkable(s.l, s.x, s.z); };

/** `open` says which tiles belong to the place and are safe to walk on. */
export function router(crossings: Crossing[], open: (s: Spot) => boolean) {
    /** Every tile he can walk to from here without crossing anything. */
    function area(from: Spot): Set<string> {
        initPathfinding();
        const seen = new Set([key(from)]), todo = [from];
        for (let s = todo.pop(); s; s = todo.pop()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const n = spot(s.x + dx, s.z + dz, s.l);
            if (seen.has(key(n)) || !open(n) || !canTravel(s.l, s.x, s.z, dx, dz, 1, 0, CollisionType.NORMAL)) continue;
            seen.add(key(n)); todo.push(n);
        }
        return seen;
    }
    /** The crossings to take, fewest first; null when there is no way. */
    return function route(from: Spot, to: Spot): Hop[] | null {
        const been: Set<string>[] = [], queue: { at: Spot; hops: Hop[] }[] = [{ at: from, hops: [] }];
        for (let q = queue.shift(); q; q = queue.shift()) {
            if (been.some(b => b.has(key(q!.at)))) continue;
            const here = area(q.at);
            if (here.has(key(to))) return q.hops;
            been.push(here);
            for (const via of crossings) for (const [a, b] of via.oneWay ? [[via.a, via.b]] : [[via.a, via.b], [via.b, via.a]]) if (here.has(key(a!))) queue.push({ at: b!, hops: [...q.hops, { via, from: a!, to: b! }] });
        }
        return null;
    };
}

/** The shortest walk (without diagonals) to any of the goals that stays off `shut` tiles, for npcs that can't be walked through; null when they have it closed off. */
export function around(from: Spot, goals: Spot[], shut: (s: Spot) => boolean): Spot[] | null {
    initPathfinding();
    const back = new Map<string, Spot | null>([[key(from), null]]), queue = [from], want = new Set(goals.map(key));
    for (const s of queue) {
        if (want.has(key(s))) { const path: Spot[] = []; for (let c: Spot = s, b = back.get(key(c)); b; c = b, b = back.get(key(c))) path.unshift(c); return path; }
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const n = spot(s.x + dx, s.z + dz, s.l);
            if (back.has(key(n)) || shut(n) || Math.max(Math.abs(n.x - from.x), Math.abs(n.z - from.z)) > 20 || !canTravel(s.l, s.x, s.z, dx, dz, 1, 0, CollisionType.NORMAL)) continue;
            back.set(key(n), s); queue.push(n);
        }
    }
    return null;
}
