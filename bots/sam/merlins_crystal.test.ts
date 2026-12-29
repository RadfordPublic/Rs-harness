import { expect, test } from 'bun:test';
import { readJournal } from './merlins_crystal';

// Later pages repeat the earlier lines struck out, so the newest one has to win.
test('the journal says which step comes next', () => {
    const lines: [string, string][] = [
        ['I can start this quest by speaking to King Arthur', 'start'], ['I should ask the other Knights if they have any advice', 'gawain'],
        ['who lives in an impenetrable fortress south of here', 'lancelot'], ['There might be a way to enter with a delivery by sea', 'keep'],
        ['To bind Thrantax to my will I will need the following', 'bind'], ['I should free Merlin by using Excalibur on the crystal', 'smash'],
        ['Now that Merlin is freed I should speak to King Arthur', 'reward'], ['QUEST COMPLETE!', 'done'],
    ];
    let page = '';
    for (const [line, step] of lines) { page = step === 'gawain' ? line : `${page} ${line}`; expect(readJournal(page)).toBe(step as never); }
    expect(() => readJournal('')).toThrow();
});
