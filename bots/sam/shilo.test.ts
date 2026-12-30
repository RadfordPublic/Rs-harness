import { expect, test } from 'bun:test';
import { readJournal } from './shilo';

// Finished lines stay on the page, so every page holds the older ones too.
test('the journal says which step comes next', () => {
    const pages: [string, string][] = [
        ["I need to find the location of 'Ah Za Rhoon'.", 'mound'], ["I've found a mound of earth in the jungle which seems curious.", 'mound'], ['The cavern system I found might be Ah Za Rhoon, if I could identify', 'temple'],
        ['I should check this place out for possible clues about Rashiliyia and her final resting place.', 'door'], ["I'd better search it thoroughly and see if I can find her remains.", 'tomb'], ["I need to find Rashiliya's remains so that", 'tomb'], ["I have Rashiliyia's remains. I need to find a way", 'rest'], ['QUEST COMPLETE!', 'done'],
    ];
    let page = '';
    for (const [line, step] of pages) expect(readJournal(page += ` ${line}`)).toBe(step as never);
    expect(readJournal('I can start this quest by speaking to Mosol Rei')).toBe('start');
});
