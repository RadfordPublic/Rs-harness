import { expect, test } from 'bun:test';
import { readJournal } from './fishing_contest';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by speaking to the Dwarves', 'start'], ['They gave me a Fishing Contest Pass to enter the contest. I need to bring them back the Hemenster Fishing Trophy', 'compete'],
        ['My fishing spot in the contest is next to the willow tree', 'compete'], ['My fishing spot in the contest is next to the pipes', 'compete'], ['I should take the Trophy back to the Dwarf', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
