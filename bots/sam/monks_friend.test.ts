import { expect, test } from 'bun:test';
import { readJournal } from './monks_friend';

test('the furthest line of the journal decides', () => {
    let text = '';
    for (const [line, step] of [
        ['I need to find a secret cave that is hidden under a ring of stones', 'blanket'], ['I found the secret cave and gave back the blanket.', 'party'], ['I agreed to find Brother Cedric. He is somewhere in the forest', 'cedric'],
        ['I need to take him a jug of water', 'water'], ['He needs some wood for his cart', 'wood'], ['Brother Cedric said that I should tell Brother Omad that he is on the way.', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) { text += ` ${line}`; expect(readJournal(text)).toBe(step); }
    expect(readJournal('I can start this quest by speaking to Brother Omad')).toBe('start');
    expect(() => readJournal('something else')).toThrow();
});
