import { expect, test } from 'bun:test';
import { readJournal } from './observatory';

test('the furthest line of the journal decides', () => {
    const list = ['3 wooden planks', '1 bronze bar', '1 molten glass', '1 lens mould'], after = (n: number) => `Seems the observatory telescope needs repairing ${list.slice(0, n).join(' ')}`;
    expect(readJournal('I can start this quest by talking to the professor')).toBe('start');
    for (const [n, step] of [[1, 'planks'], [2, 'bronze'], [3, 'glass'], [4, 'mould']] as const) expect(readJournal(after(n))).toBe(step);
    const made = `${after(4)} So, he wants me to create the lens by using the molten glass with the mould.`;
    expect(readJournal(made)).toBe('lens');
    expect(readJournal(`${made} The professor has gone ahead to the Observatory.`)).toBe('telescope');
    expect(readJournal(`${made} The professor has eagerly gone ahead to the Observatory. QUEST COMPLETE!`)).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
