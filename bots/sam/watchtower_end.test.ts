import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { plain } from '../shared/quest';
import { AT, caveAt, CAVES, readJournal } from './watchtower_end';

// The server's own journal lines, so a wording that differs from the script's shows up here.
const lines = [...readFileSync(new URL('../../server/content/scripts/quests/quest_itwatchtower/scripts/itwatchtower_journal.rs2', import.meta.url), 'utf8').matchAll(/append\(\$x, "(.*)"\)/g)].map(m => plain(m[1]!));
const page = (...parts: string[]) => parts.map(p => { const l = lines.find(l => l.includes(p)); if (!l) throw new Error(`not in the journal: ${p}`); return l; }).join(' ');

test('the journal says which step comes next', () => {
    const inside = ['I gave the ogre relic', 'I gave the north-east guard a rock cake'], caves = [...inside, "I have solved the guard's puzzle", 'I need to search the skavid caves'];
    const words = [...caves, 'I have been taught a few words'], lessons = ["- 'Ig'", "- 'Ar'", "- 'Cur'", "- 'Nod'"];
    expect(readJournal(page(...inside))).toBe('riddle');
    expect(readJournal(page(...caves))).toBe('scared');
    expect(['ig', 'ar', 'cur', 'nod', 'mad'].map((_, i) => readJournal(page(...words, ...lessons.slice(0, i))))).toEqual(['ig', 'ar', 'cur', 'nod', 'mad']);
    const after = [...inside, 'I found my way into the skavid caves'];
    expect(readJournal(page(...after, 'I have been told that the other crystals'))).toBe('nightshade');
    expect(readJournal(page(...after, 'I need to defeat the ogre shamans and find the other crystals'))).toBe('advice');
    const potion = [...after, 'I need to defeat the ogre shamans and find the other', 'I tried to defeat the shamans'];
    expect(readJournal(page(...potion, 'I need to make the potion'))).toBe('potion');
    expect(readJournal(page(...potion, 'I need to get it enchanted'))).toBe('enchant');
    const made = [...potion, 'I have made the ogre potion', 'I need to defeat the ogre shamans.'];
    expect(readJournal(`${page(...made)} Now I need to kill 6 ogre shaman(s).`)).toBe('shamans');
    const dead = [...made, 'I killed all the ogre shamans'];
    expect(readJournal(page(...dead, 'I should be able to mine the Rock'))).toBe('rock');
    expect(readJournal(page(...dead, 'I have mined the sacred rock', 'I need to return all the crystals to the Watchtower wizard'))).toBe('crystals');
    expect(readJournal(page(...dead, 'I need to return all the crystals to the Watchtower wizard', 'I need to throw the lever'))).toBe('lever');
    expect(readJournal(page(...dead, 'QUEST COMPLETE'))).toBe('done');
    expect(() => readJournal(page('I need to find evidence'))).toThrow('watchtower.ts comes first');
});

test('every spot in the caves belongs to its own cave', () => {
    for (const n of [1, 2, 3, 4, 5, 6] as const) expect([caveAt(CAVES[n].lands), caveAt(CAVES[n].at)]).toEqual([n, n]);
    expect([caveAt(AT.shade2), caveAt(AT.shade6)]).toEqual([2, 6]);
});
