import { expect, test } from 'bun:test';
import { readJournal } from './holy_grail';

test('the furthest line of the journal decides', () => {
    for (const [line, step] of [
        ['I can start this quest by speaking to King Arthur at Camelot Castle', 'start'], ['I should start my quest by speaking to Merlin in his study', 'merlin'],
        ['Merlin suggested two things to help find the Grail:', 'entrana'], ['According to a Crone on Entrana I need to go to where', 'fisherKing'],
        ['seemed invincible! I need to find a weapon that can defeat him somehow.', 'fisherKing'], ['The Fisher King is very sick. He has asked me to find his son Sir Percival', 'percival'],
        ['I should follow him to the Castle to get the Holy Grail.', 'grail'], ['Now I have the Grail with me. I should take it to Arthur.', 'arthur'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(`I started my Quest for the Holy Grail in Camelot Castle. King Arthur sent me to Merlin for advice on locating it. ${line}`)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
