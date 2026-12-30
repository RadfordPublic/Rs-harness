import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { clear, nextLever, PASSAGE, readJournal, SHORT, WALKS, type Points, type Ride } from './haunted_mine';

test('the journal decides', () => {
    expect(readJournal('I can start this quest by speaking to the Saradominist')).toBe('start');
    for (const t of ['I need to find some way, other than the sealed main entrance,\nto get into the mines.', 'Now I must reach the lower levels where', 'I have found a lift that looks promising', 'Now I can continue my search for the crystals.', 'The mines are too dark to\nnavigate at this level.']) expect(readJournal(t)).toBe('mine');
    for (const t of ['I should now find where to use this key.', 'I used this key to reach the legendary crystals, now I just need']) expect(readJournal(t)).toBe('crystals');
    expect(readJournal("QUEST COMPLETE! I've created a Salve Amulet")).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
/** hauntedmine_controls:com_222, for the switches that matter once B is on. */
const ride = (p: Points): Ride => !p.b || p.d ? 'sunk' : !p.a ? 'back' : p.c || p.j ? 'sunk' : 'through';
test('the cart gets through from any setting of the switches', () => {
    for (let bits = 0; bits < 32; bits++) {
        const p: Points = { a: !!(bits & 1), b: !!(bits & 2), c: !!(bits & 4), d: !!(bits & 8), j: !!(bits & 16) };
        let found = false, pulls = 0, rides = 1;
        for (; ride(p) !== 'through'; rides++) { if (ride(p) === 'back' && !found) { found = true; pulls = 0; } const l = nextLever(found, pulls++); p[l] = !p[l]; expect(rides).toBeLessThan(16); }
    }
});
test('he waits for the cart to pass', () => {
    expect(clear(4510, 4503, 4500, 4501)).toBe(true);    // it just went by, going down
    expect(clear(4510, 4503, 4500, 4499)).toBe(false);   // coming up at him
    expect(clear(4510, 4503, 4495, 4494)).toBe(true);    // coming, but far off
    expect(clear(4503, 4496, 4500, 4501)).toBe(false); expect(clear(4503, 4496, 4505, 4504)).toBe(true); expect(clear(4503, 4496, 4505, 4506)).toBe(false);
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 12000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
    for (const way of [PASSAGE, [...PASSAGE].reverse(), SHORT]) for (let i = 1; i < way.length; i++) { const p = findLongPath(0, ...way[i - 1]!, ...way[i]!, 500), e = p.at(-1); expect([e?.x, e?.z]).toEqual(way[i]!); }
}, 60_000);
