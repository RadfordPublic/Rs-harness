import { expect, test } from 'bun:test';
import { HERBS, readJournal } from './jungle_potion';

test('the journal says which herb comes next', () => {
    expect(readJournal('I can start this quest by speaking to Trufitus Shakaya')).toBe('start');
    for (const [name, herb] of [['Snakeweed', 'snakeweed'], ['Snake Weed', 'snakeweed'], ['Ardrigal', 'ardrigal'], ['Sito Foil', 'sitofoil'], ['Volencia Moss', 'volenciamoss'], ['Rogues Purse', 'roguespurse'], ['Rogue Purse', 'roguespurse']])
        for (const line of [`I need to pick some fresh ${name} for Trufitus.`, `I picked some fresh ${name} for Trufitus. I need to give the ${name} to Trufitus.`]) {
            expect(readJournal(line)).toBe(herb as never);
            expect(Object.keys(HERBS)).toContain(readJournal(line));
        }
    expect(readJournal('I should speak to Trufitus.')).toBe('finish');
    expect(readJournal('QUEST COMPLETE!')).toBe('done');
});
