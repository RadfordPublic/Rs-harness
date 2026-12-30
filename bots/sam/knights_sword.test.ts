import { expect, test } from 'bun:test';
import { readJournal } from './knights_sword';

test('the furthest line of the journal decides', () => {
    const pie = "I found an Imcando dwarf named Thurgo. He wasn't very talkative until I gave him a Redberry pie, which he gobbled up. ", pic = 'Turgo needed a picture of the sword before he could start work on a replacement. ';
    for (const [line, step] of [
        ["I can start this quest by talking to the Squire", 'start'], ['The Squire suggests I speak to Reldo in the Varrock Palace', 'reldo'], ['they dislike strangers, and LOVE redberry pies.', 'pie'],
        [`${pie}He will help me now I have gained his trust through pie.`, 'ask'], [`${pie}Thurgo needs a picture of the sword before he can help.`, 'picture'],
        [`${pie}Turgo needed a picture of the sword to replace. The Squire told me about a portrait of Sir Vyvin's father`, 'portrait'],
        [`${pie}${pic}According to Thurgo to make a replica sword he will need two Iron Bars and some Blurite Ore.`, 'materials'], [`${pie}${pic}I should return it to the Squire for my reward.`, 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
