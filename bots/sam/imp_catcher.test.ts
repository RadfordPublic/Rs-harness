import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, ROUND } from './imp_catcher';

test('the journal decides', () => {
    expect(readJournal("I can start this quest by talking to Wizard Mizgog in the Wizards' Tower.")).toBe('start');
    expect(readJournal('I have spoken to Wizard Mizgog. I need to collect some items by killing Imps. 1 Black Bead.')).toBe('beads');
    expect(readJournal('I have spoken to Wizard Mizgog. I have collected all the beads. QUEST COMPLETE!')).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
test('the imp round can be walked', async () => {
    await initPathfinding();
    let at = { x: 2726, z: 3490 };
    for (const p of [...ROUND, ROUND[0]!]) { const e = findLongPath(0, at.x, at.z, p.x, p.z, 1000).at(-1); expect([e?.x, e?.z]).toEqual([p.x, p.z]); at = p; }
}, 60_000);
