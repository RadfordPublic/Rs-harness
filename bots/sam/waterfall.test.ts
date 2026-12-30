import { expect, test } from 'bun:test';
import { PILLARS, readJournal } from './waterfall';

// Later pages repeat the earlier lines struck out, so the newest one has to win.
test('the journal says which step comes next', () => {
    const pages: [string, string][] = [
        ['I can start this quest by speaking to Almera', 'start'], ['Her son was missing so I offered to help find him.', 'hudon'],
        ['Maybe I need to do a little research.', 'book'], ['it appears that the pebble is used to enter the tomb.', 'tomb'],
        ['I have managed to enter the tomb of Glarial.', 'falls'], ['However, it is floating out of reach.', 'falls'],
        ['The Chalice was floating out of reach but I worked out how to raise the floor', 'ashes'], ['QUEST COMPLETE!', 'done'],
    ];
    let page = '';
    for (const [line, step] of pages) { page = step === 'hudon' ? line : `${page} ${line}`; expect(readJournal(page)).toBe(step as never); }
});
test('six pillars', () => expect(new Set(PILLARS.map(p => `${p.x},${p.z}`)).size).toBe(6));
