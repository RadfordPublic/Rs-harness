import { expect, test } from 'bun:test';
import { DOOR, readJournal } from './family_crest';

test('the journal says which step comes next', () => {
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Dimintheis', 'start'], ['I need to find his son Caleb.', 'caleb'], ['Caleb will let me have his piece in return for:', 'fish'], ['I have one crest piece, I need to find the other two', 'where'],
        ['Caleb told me his brother Avan is on a treasure hunt', 'trader'], ['The Al-Kharid Gem Trader told me that Avan is wearing', 'avan'], ['I should find a dwarf named Boot', 'boot'], ["Avan will give me his crest piece if I can bring him a ruby ring", 'gold'],
        ['The final crest piece is with their brother Johnathon', 'johnathon'], ['I found Johnathon looking very ill at the Jolly Boar Inn', 'cure'], ['Johnathon lost his piece of the family crest to a demon', 'demon'], ['QUEST COMPLETE!', 'done'],
    ];
    for (const [line, step] of lines) expect(readJournal(line)).toBe(step as never);
    expect(readJournal('I found Johnathan looking very ill at the Jolly Boar Inn. Johnathon lost his piece of the family crest to a demon')).toBe('demon');
});

// The order `mine` pulls them in, checked against what each door needs.
test('every door is open when he gets to it', () => {
    let north = true, south = false;
    const open = (d: keyof typeof DOOR) => expect([d, DOOR[d].north, DOOR[d].south]).toEqual([d, north, south]);
    open('northUp'); south = true; open('bothUp'); north = false; open('room'); open('room');
    north = true; open('bothUp'); south = false; open('northUp'); open('gold');
});
