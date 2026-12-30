import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS, woo } from './miscellania';

test('the furthest line counts', () => {
    const lines: [string, string][] = [['I offered to become the new ruler. I need to negotiate peace with Etceteria.', 'queen'], ['I talked to Queen Sigrid. She wants King Vargas to recognise Etceteria as a sovereign nation.', 'recognise'], ['King Vargas will recognise Etceteria if it changes its national anthem.', 'anthem'], ['I need to find a bard to compose the anthem.', 'bard'], ['Maybe I should find someone to correct it.', 'correct'],
        ['I should show the anthem to Queen Sigrid.', 'show'], ['I should show this to King Vargas.', 'treaty'], ['The King needs a large pen to sign the treaty.', 'pen'], ['I gave the King the giant pen, and he signed the treaty.', 'last'], ['I need to get the support of the population.', 'support']];
    let page = ''; for (const [line, step] of lines) { page += ` ${line}`; expect(readJournal(page)).toBe(step as never); }
    expect(readJournal('I can start this quest by talking to King Vargas')).toBe('start'); expect(readJournal(`${page} QUEST COMPLETE!`)).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
test('the Princess', () => {
    expect(woo(['You monster!', 'Hahahaha!', "I don't know why they bother..."])).toBe('Hahahaha!');
    expect(woo(['Hahahaha!', 'He probably deserved it.', 'What happened next?'])).toBe('What happened next?');
    expect(woo(["It's boring.", 'Well, I\'ve seen better...'])).toBeUndefined();
});
test('the Prince', () => {
    expect(woo(['And then what happened?', 'Be still, my heart.', "That doesn't even rhyme!"])).toBe('Be still, my heart.');
    expect(woo(['Wait, are you the moth or the mage?', 'How poetic.'])).toBe('How poetic.');
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 20_000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
