import { describe, expect, test } from 'bun:test';
import { router, spot as p } from '../shared/route';
import { AT, readJournal } from './elemental_workshop';

describe('Elemental Workshop', () => {
    test('the journal decides the step', () => {
        const old = 'I have found a battered book in a house in Seers Village. It tells of magic ore and a workshop created to fashion it. ', cut = `${old}Cutting open the spine of the book with a blade, I found a key hidden under the leather binding. `;
        const wheel = 'I managed to get the waterwheel in the northern water area going ', bellows = 'The bellows in the eastern air area are now fixed, ', lit = 'I lit the furnace with lava taken from the trough, ', end = 'There is obviously lots to do here.';
        expect([`I can start this quest by reading a book`, `${old}Where is this workshop`, `${cut}Where is this workshop`, cut + end, cut + wheel + end, cut + wheel + bellows + end, cut + wheel + bellows + lit + end, `${old}QUEST COMPLETE!`].map(readJournal))
            .toEqual(['book', 'slash', 'enter', 'water', 'bellows', 'lava', 'shield', 'done']);
    });
    test('everything in the workshop can be walked to', () => {
        const walk = router([], () => true);
        for (const [k, t] of Object.entries(AT)) if (t.z > 6000) expect([k, walk(p(AT.stairs.x, AT.stairs.z), p(t.x, t.z))?.length]).toEqual([k, 0]);
    }, 60_000);
});
