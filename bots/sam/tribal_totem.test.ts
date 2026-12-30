import { expect, test } from 'bun:test';
import { readJournal, turns } from './tribal_totem';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by speaking to Kangai Mau', 'start'], ['I need to get into Lord Handelmorts Mansion in Ardougne', 'label'], ['I should get the R.P.D.T. men to deliver the crate now.', 'deliver'],
        ['I should get Wizard Cromperty to teleport me inside now.', 'teleport'], ['I need to find the combination for the security door.', 'door'], ['I should find the Tribal Totem and return it!', 'totem'],
        ['I should take the tribal totem back to Kangai Mau in Brimhaven', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
test('the door letters turn the short way round', () => {
    const count = (b: number) => turns('KURT').filter(x => x === b).length;
    expect([765, 766, 768, 770].map(count)).toEqual([10, 6, 9, 7]);
    expect(turns('KURT').length).toBe(32);
});
