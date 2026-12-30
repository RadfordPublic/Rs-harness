import { expect, test } from 'bun:test';
import { readJournal } from './fight_arena';

test('the furthest line of the journal decides', () => {
    const lines = [
        ['I can start this quest by speaking to Lady Servil', 'start'], ['I should go to the Fight Arena and try to find her family.', 'armour'], ['Luckily I found some Khazard armour in a chest', 'guard'],
        ['he really likes Khali Brew.', 'brew'], ["Now I've got the keys I should try to rescue", 'cell'], ['I need to protect Jeremy and his father from a huge Ogre.', 'ogre'],
        ['I should talk to Jeremy in the Fight Arena!', 'jeremy'], ["I'm going to have to fight in the Arena!", 'jail'], ['General Khazard ordered me to fight his pet, Bouncer.', 'bouncer'],
        ['Now I should go and tell Lady Servil the good news.', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const;
    let page = '';
    for (const [line, step] of lines) expect(readJournal(page += ` ${line}`)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
