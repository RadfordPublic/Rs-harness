import { expect, test } from 'bun:test';
import { findLongPath } from '../../sdk/pathfinding';
import { chamberFloor, eatForRoom, gap, GEAR, HALL, HIVE_HOLE, HIVE_ROPE, isQueen, killed, LAIR, LANDING, leaveWhy, looterNext, lootRank, meleeSide, PASS_SOUTH, QUEEN_HOLE, SHANTAY, standOff, teamBroken, track, type Beat, type Queen } from './kq';
import type { Pt } from './lib';

// bun test ./bots/shared/kq.test.ts   (from rs-sdk/). The path map takes about 20 s to load.
const npc = (id: number, hp: number | null) => ({ id, index: 7, hp, x: 3476, z: 9498, tileX: 3474, tileZ: 9496 });
const flying = (hp: number | null): Queen => ({ index: 7, form: 2, hurt: true, hp, x: 3474, z: 9496 });

test('the first form dying is not a kill, nor is its 0 hp left on the second', () => {
    let q = track(track(null, npc(1158, 200)), npc(1158, 0));
    expect(killed(q, false)).toBe(false);
    q = track(q, npc(1160, 0));
    expect([q!.form, q!.hp, killed(q, false)]).toEqual([2, null, false]);
    q = track(track(q, npc(1160, 90)), npc(1160, null));
    expect([q!.hp, killed(q, false)]).toEqual([90, false]);   // out of sight, not dead
    q = track(q, npc(1160, 0));
    expect([killed(q, true), killed(q, false)]).toEqual([false, true]);
    expect([1158, 1159, 1160].map(id => isQueen({ id }))).toEqual([true, false, true]);
});

test('when to leave', () => {
    const ok = { food: 10, prayer: 60, pots: 2 };
    expect(leaveWhy(ok, null, null)).toBeNull();
    expect(leaveWhy(ok, null, 'sam went silent')).toBe('sam went silent');
    expect(leaveWhy({ ...ok, food: 3 }, flying(200), null)).toBe('food low');
    expect(leaveWhy({ ...ok, food: 3 }, flying(30), null)).toBeNull();
    expect(leaveWhy({ ...ok, food: 0 }, flying(30), null)).toBe('food low');
    expect(leaveWhy({ ...ok, prayer: 10 }, null, null)).toBeNull();
    expect(leaveWhy({ ...ok, prayer: 10, pots: 0 }, null, null)).toBe('prayer low');
});

test('one bot out or silent breaks the team', () => {
    const at = (phase: Beat['phase'], age = 0) => [{ bot: 'sam', beat: { bot: 'sam', phase, at: 100_000 - age, hp: 99, food: 9, prayer: 99, x: 0, z: 0 } }];
    expect(teamBroken(at('fight'), 100_000, true)).toBeNull();
    for (const p of ['leave', 'home', 'failed', 'dead'] as const) expect(teamBroken(at(p), 100_000, false)).toContain('out');
    expect(teamBroken(at('fight', 20_000), 100_000, true)).toContain('silent');
    expect(teamBroken([{ bot: 'sam', beat: null }], 100_000, false)).toBeNull();
    expect(teamBroken([{ bot: 'sam', beat: null }], 100_000, true)).toContain('silent');
});

test('the looter goes once the things show, and home when all are out', () => {
    const beat = (bot: string, phase: Beat['phase'], fellAgo?: number, age = 0) => ({ bot, beat: { bot, phase, at: 100_000 - age, hp: 99, food: 9, prayer: 99, x: 0, z: 0, ...(fellAgo === undefined ? {} : { fell: { x: 3480, z: 9490, level: 0, at: 100_000 - fellAgo } }) } });
    const next = (m: ReturnType<typeof beat>[], done: string[] = []) => looterNext(m, new Set(done), 100_000);
    expect(next([beat('sam', 'fight'), beat('samherb', 'fight')])).toBe('wait');
    expect(next([beat('sam', 'home'), beat('samherb', 'dead', 10_000)])).toBe('wait');
    expect(next([beat('sam', 'home'), beat('samherb', 'dead', 40_000)])).toMatchObject({ fetch: 'samherb' });
    expect(next([beat('sam', 'home'), beat('samherb', 'dead', 40_000)], ['samherb'])).toBe('home');
    expect(next([beat('sam', 'home'), beat('samherb', 'dead', 90_000)])).toBe('home');   // gone
    expect(next([beat('sam', 'dead', 50_000), beat('samherb', 'dead', 40_000)])).toMatchObject({ fetch: 'sam' });
    expect(next([beat('sam', 'home'), beat('samherb', 'leave')])).toBe('wait');   // may still fall
    expect(next([beat('sam', 'home'), beat('samherb', 'leave', undefined, 20_000)])).toBe('home');   // silent
});

test('gear and loot', () => {
    const melee = Object.values(GEAR.melee).flat(), takes = (n: string) => melee.some(re => re.test(n));
    expect(['Abyssal whip', 'Dragon longsword', 'Rune full helm', 'Rune chainbody', 'Rune kiteshield', 'Rune sq shield', 'Dragon platelegs'].every(takes)).toBe(true);
    expect(['Dragon med helm', 'Dragonfire shield', 'Nose peg'].some(takes)).toBe(false);
    expect([lootRank('Dragon chainbody', 1, false), lootRank('Rune chainbody', 1, false), lootRank('Wine of zamorak', 20, false)]).toEqual([0, 1, 2]);
    expect([lootRank('Rune arrow', 12, false), lootRank('Rune arrow', 12, true), lootRank('Rune arrow', 100, false), lootRank('Bones', 1, true)]).toEqual([-1, 2, 2, -1]);
});

test('ordinary loot never costs the food for the next kill', () => {
    const pearls = lootRank('Oyster pearls', 1, false), chain = lootRank('Dragon chainbody', 1, false);
    expect([eatForRoom(pearls, 9), eatForRoom(pearls, 8), eatForRoom(chain, 8), eatForRoom(chain, 4)]).toEqual([true, false, true, false]);
});

test('every leg can be walked', () => {
    const legs: [number, Pt, Pt][] = [
        [0, { x: 3092, z: 3243 }, { x: 3099, z: 3258 }], [0, { x: 3099, z: 3258 }, { x: 3243, z: 3207 }], [0, { x: 3243, z: 3207 }, { x: 3266, z: 3228 }],
        [0, { x: 3269, z: 3228 }, SHANTAY], [0, SHANTAY, { x: 3269, z: 3167 }], [0, PASS_SOUTH, HIVE_HOLE],
        [2, HIVE_ROPE, HALL], [2, HALL, QUEEN_HOLE], [2, QUEEN_HOLE, HIVE_ROPE], [0, LANDING, LAIR], [0, LAIR, LANDING],
    ];
    for (const [level, a, b] of legs) {
        const path = findLongPath(level, a.x, a.z, b.x, b.z);
        expect([level, a, path.at(-1)?.x, path.at(-1)?.z]).toEqual([level, a, b.x, b.z]);
    }
}, 60_000);

test('places around her, wherever she stands', () => {
    const floor = chamberFloor();
    expect(floor.size).toBeGreaterThan(800);
    expect(floor.size).toBeLessThan(2000);   // the void outside would add thousands
    const q = { x: 3474, z: 9496 }, sam = meleeSide(0, q, floor)!, herb = meleeSide(1, q, floor)!;
    expect(Math.abs(sam.x - herb.x)).toBe(6);
    expect(new Set([0, 1, 2, 3].map(i => JSON.stringify(meleeSide(i, q, floor)))).size).toBe(4);   // four fighters, four sides
    let spots = 0, lonely = 0;
    for (let x = 3464; x <= 3503; x++) for (let z = 9484; z <= 9516; z++) {
        const at = { x, z };
        let fits = true;
        for (let i = 0; i < 25; i++) fits &&= floor.has(`${x + i % 5},${z + Math.floor(i / 5)}`);
        if (!fits) continue;
        spots++;
        const mates = [meleeSide(0, at, floor), meleeSide(1, at, floor)];
        expect(mates.every(m => m && gap(m, at) === 1)).toBe(true);
        const p = standOff(LANDING, at, mates as Pt[], floor);
        expect(p && gap(p, at) >= 6 && gap(p, at) <= 7).toBe(true);
        if (mates.some(m => Math.max(Math.abs(m!.x - p!.x), Math.abs(m!.z - p!.z)) <= 5)) lonely++;
    }
    console.log(`${spots} places she can stand, ${lonely} where the archer shares her splash`);
    expect(spots).toBeGreaterThan(100);
}, 60_000);
