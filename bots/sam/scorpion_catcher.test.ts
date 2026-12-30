import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './scorpion_catcher';

test('the journal and the cage decide', () => {
    const hint = "I've spoken to a Seer and been given the location of one of the Kharid Scorpions. The first Kharid Scorpion is in a secret room near some nasty spiders with two coffins nearby.";
    expect(readJournal('I can start this quest by speaking to Thormac')).toBe('start');
    expect(readJournal("I need to go to the Seers' Village and talk to the Seers about the lost Kharid Scorpions.", 456)).toBe('seer');
    expect([undefined, 456, 459, 463].map(cage => readJournal(hint, cage))).toEqual(['catch', 'catch', 'catch', 'finish']);
    expect(readJournal(hint + ' QUEST COMPLETE!')).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 6000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
    const [level, x, z, X, Z] = WALKS.wall;   // past the locked gate, and never back through it
    expect(findLongPath(level, x, z, X, Z, 6000).filter(t => t.x >= 2924)).toEqual([]);
}, 60_000);
