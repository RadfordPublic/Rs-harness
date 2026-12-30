import { expect, test } from 'bun:test';
import { readJournal } from './dwarf_cannon';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by speaking to the Commander of the Black Watch.', 'start'], ['My first task is to fix the broken railings in the dwarves defensive perimeter.', 'railings'],
        ['I have repaired all the broken railings, I should report back to the Commander.', 'report'], ['The Commander has asked me to check up on his guards at the watchtower', 'tower'],
        ['I went to the watchtower. I should take them back to the Commander.', 'tower'], ['He sent me to find the Goblin base.', 'cave'], ["I found the Goblin's base. Next I need to find the Dwarf child.", 'child'],
        ['I need to speak to the Commander again.', 'report'], ['The Commander has asked me to fix the multicannon.', 'cannon'], ['The Commander asked me to find Nulodion the Cannon Engineer', 'nulodion'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(readJournal('I need to speak to the Commander again.', true)).toBe('finish');
    expect(() => readJournal('something else')).toThrow();
});
