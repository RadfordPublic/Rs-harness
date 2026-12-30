import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './horror';

test('the journal decides', () => {
    const worried = 'Larrissa is very worried about her boyfriend Jossik. I need to repair the bridge leading to Rellekka. ', inn = 'I repaired the bridge leading to Rellekka and got a key from Gunnjorn so I could enter the lighthouse. ';
    const fixed = inn + 'I managed to repair the lighthouse light with some molten glass, some swamp tar and a tinderbox. ';
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Larrissa at the Lighthouse', 'start'], [worried + 'I also need to get the lighthouse key from her cousin Gunnjorn.', 'key'], [worried + 'I also need to use the key I got from Gunnjorn to enter the lighthouse.', 'enter'],
        [inn + 'I have re-tarred the lighthouse torch. Now I need to find some way of fixing the lighthouse lamp.', 'lamp'], [fixed + "I must search this place and find out what has happened to Larrissa's boyfriend Jossik!", 'jossik'],
        [fixed + 'I found Jossik in an underground cavern. I must defeat these sea monsters to save him!', 'jossik'], ['I found a strange casket. QUEST COMPLETE!', 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 6000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
