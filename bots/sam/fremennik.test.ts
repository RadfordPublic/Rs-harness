import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { AT, FOREST, hunt, MAZE, readJournal, riddle, trials } from './fremennik';

const page = (won: string[], going: string[]) => `I should try and find some of the council members ${won.map(t => `I now have the ${t}'s vote at the council.`).join(' ')} ${going.map(t => `The ${t} will vote for me if I can pass his trial`).join(' ')}`;
const ALL = ['Navigator', 'Merchant', 'Hunter', 'Bard', 'Reveller', 'Warrior', 'Seer'];
test('the journal decides', () => {
    expect(readJournal('I can start this quest by speaking to Chieftain Brundt')).toBe('start');
    expect(readJournal(page([], ALL.slice(1)))).toBe('ask');
    expect(readJournal(page([], ALL))).toBe('Navigator');
    expect(readJournal(page(ALL.slice(0, 3), ALL.slice(3)))).toBe('Bard');
    expect(trials(page(['Seer'], ['Hunter'])).filter(([, s]) => s !== 'unasked')).toEqual([['Hunter', 'going'], ['Seer', 'won']]);
    expect(readJournal(page(ALL, []))).toBe('chief');
    expect(readJournal('QUEST COMPLETE! They also gave me a new name')).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
test('the riddles', () => {
    expect(riddle('My first is in mage, but not in wizard. My second in goblin')).toBe('MIND');
    expect(riddle('My first is in water, and also in tea.')).toBe('TIME');
    expect(riddle('My first is in wizard, but not in a mage.')).toBe('WIND');
    expect(riddle('My whole cannot die as long as it has food. What am I?')).toBe('FIRE');   // the first page can go by unread
    expect(() => riddle('What has it got in its pocket?')).toThrow();
});
test('the talisman closes in on the Draugen, wherever it hides', () => {
    for (let k = 0; k < 200; k++) {
        const it = { x: 2640 + (k * 37) % 100, z: 3555 + (k * 53) % 175 }; let at = { x: 2660, z: 3654 }, box = FOREST, steps = 0;
        while (Math.hypot(at.x - it.x, at.z - it.z) >= 4) {
            const [dx, dz] = [it.x - at.x, it.z - at.z], said = `${dz > 0 ? 'north' : dz < 0 ? 'south' : ''}${dx && dz ? '-' : ''}${dx > 0 ? 'east' : dx < 0 ? 'west' : ''}`;
            box = hunt(box, at, said); at = { x: Math.round((box.x[0] + box.x[1]) / 2), z: Math.round((box.z[0] + box.z[1]) / 2) };
            expect(++steps).toBeLessThan(12);
        }
    }
});
test('the maze and the village', async () => {
    await initPathfinding();
    const gap = (l: number, x: number, z: number, X: number, Z: number) => { const e = findLongPath(l, x, z, X, Z, 20_000).at(-1) ?? { x, z }; return Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)); };
    let at: [number, number] = [2631, 10004];
    for (const [, [x, z], to] of MAZE) { expect(gap(0, ...at, x, z)).toBeLessThanOrEqual(2); at = to; }
    const bad = Object.entries(AT).filter(([name, [l, x, z]]) => gap(l, 2659, 3668, x, z) > 2 || gap(l, 2726, 3491, x, z) > 2).map(([name]) => name);
    expect(bad).toEqual([]);
}, 90_000);
