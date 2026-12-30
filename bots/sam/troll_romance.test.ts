import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './troll_romance';

test('the journal decides', () => {
    const ug = 'I have spoken to Ug and found out that he is in love with Aga. ', aga = ug + 'I have spoken to Aga and found out that her heart could be won with a certain flower. ', tenzing = aga + 'I have spoken to Tenzing who told me where to find Trollweiss and that I will need a sled to get there. ';
    const dunstan = tenzing + 'Dunstan told me what he needs for the sled. ', sled = dunstan + 'I got some yew logs, an iron bar and rope and gave them to Dunstan who made a sled for me. ', waxed = sled + 'I have made some sled wax and waxed the sled. ', flower = waxed + 'I got the Trollweiss. ', given = flower + 'I have given the Trollweiss to Ug. ';
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Ug', 'start'], [ug + 'I should speak to Aga.', 'aga'], [aga + 'I should ask someone about Trollweiss who knows a lot about these mountains.', 'tenzing'], [tenzing + 'I should talk to Dunstan about the sled.', 'dunstan'],
        [dunstan + 'I need some yew or maple logs, an iron bar and rope for the sled.', 'dunstan'], [sled + 'I need to get wax, swamp tar and a cake tin to make some sled wax.', 'wax'], [waxed + 'I need to get the Trollweiss from the plateau past the realm of the ice trolls.', 'flower'],
        [flower + 'I should give the Trollweiss to Ug.', 'ug'], [given + 'I have to defeat Arrg.', 'arrg'], [given + 'I have defeated Arrg. I should talk to Ug to get my reward.', 'ug'], [given + 'QUEST COMPLETE!', 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 4000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
