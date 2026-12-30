import { expect, test } from 'bun:test';
import { readJournal } from './sea_slug';

test('the furthest line of the journal decides', () => {
    const fish = "I need to get to the Fishing Platform and find out what's happened to Kent and Kennith.";
    for (const [line, step] of [
        ['I can start this quest by speaking to Caroline', 'start'], [`I need to talk to Holgart He'll take me to the Fishing Platform. ${fish}`, 'holgart'],
        [`I've spoken to Holgart, but his boat is broken. He needs me to bring him some Swamp Paste. ${fish}`, 'paste'], [`I need to take the Swamp Paste to Holgart ${fish}`, 'paste'],
        ['I need to find Kent and Kennith.', 'kennith'], ['I need to find Kent.', 'kent'], ['I should find a way of lighting this damp torch.', 'torch'],
        ["Kennith won't go near the Sea Slugs. I need to find another way to get him out.", 'escape'], ['I need to take the boat back to shore and talk to Caroline.', 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(line)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
