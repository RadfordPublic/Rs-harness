import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { LEGS } from '../shared/trollheim';
import { readJournal } from './troll_stronghold';

test('the journal decides', () => {
    const promise = 'I promised Denulth that I would rescue Godric from the Troll Stronghold ', dad = promise + 'I have defeated the Troll Champion. ', prison = dad + 'I have found my way into the Troll Stronghold I have found my way into the prison. ';
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Denulth in his tent', 'start'], [promise + 'I have to defeat the Troll Champion to get past the Arena', 'dad'], [dad + 'I have to find a way to get into the Troll Stronghold', 'prison'],
        [dad + 'I have found my way into the Troll Stronghold I have the prison key. I have to get into the prison', 'prison'], [prison + "I've rescued Mad Eadgar. I have to rescue Godric", 'free'],
        [prison + "I've rescued Godric and Mad Eadgar. I should return and tell Dunstan his son is safe.", 'tell'], [prison + "I've rescued Godric. QUEST COMPLETE!", 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('every leg can be walked', async () => {
    await initPathfinding();
    const bad = Object.entries(LEGS).filter(([, { level, from, to }]) => { const e = findLongPath(level, ...from, ...to, 3000).at(-1); return !e || Math.max(Math.abs(e.x - to[0]), Math.abs(e.z - to[1])) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
