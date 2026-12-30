import { expect, test } from 'bun:test';
import { readJournal } from './hazeel_cult';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by talking to Sir Ceril Carnillean', 'start'], ['The Cult who were responsible live in a cave South of the Carnillean Mansion', 'clivet'], ['He told me a pack of lies about the Carnilleans', 'clivet'],
        ['He jumped onto a raft and headed into the sewer system. I need to find a way to follow.', 'hideout'], ["I should return Ceril's armour and tell him about Jones", 'armour'],
        ['I have to find some evidence linking Butler Jones to the Cult', 'proof'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
