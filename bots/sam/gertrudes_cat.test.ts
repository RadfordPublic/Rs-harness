import { expect, test } from 'bun:test';
import { readJournal } from './gertrudes_cat';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by talking to Gertrude.', 'start'], ['I need to speak to Shilop and Wilough at the marketplace.', 'boys'], ['I need to go to their play area and find the lost cat', 'milk'],
        ["I found the lost cat but it won't come back. I still need to get her to follow me home.", 'sardine'], ['I gave the cat milk and sardines. I still need to get her to follow me home.', 'kittens'],
        ['I gave the cat milk and sardines. I gave Fluffs her kitten back. She ran off home.', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
