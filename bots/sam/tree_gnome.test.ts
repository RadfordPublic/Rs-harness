import { expect, test } from 'bun:test';
import { inStronghold, readJournal } from './tree_gnome';

test('the last line of the journal decides', () => {
    const lines = [
        ['I can start this quest by speaking to Bolren at the center', 'start'], ['Commander Montai, North of the maze, can help me get it', 'montai'], ['I need to bring Montai logs to fortify', 'logs'],
        ['I should speak to Montai again and see', 'ask'], ['I need to head into the Battlefield and find', 'ballista'], ['With the Khazard stronghold exposed I should', 'orb'],
        ['I should return the orb to King Bolren immediately', 'return'], ['I should retrieve the two remaining orbs from the warlord', 'warlord'], ['I should return them now to King Bolren where', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const;
    let text = '';
    for (const [line, step] of lines) { text += ` ${line}`; expect(readJournal(text)).toBe(step); }
    expect(() => readJournal('something else')).toThrow();
});
test('in front of the crumbled wall is still outside', () => {
    for (const [x, z] of [[2509, 3252], [2505, 3251], [2502, 3250]] as const) expect(inStronghold({ x, z })).toBe(false);
    for (const [x, z] of [[2509, 3254], [2503, 3253], [2502, 3251]] as const) expect(inStronghold({ x, z })).toBe(true);
});
