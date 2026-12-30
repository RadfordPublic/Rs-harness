import { expect, test } from 'bun:test';
import { readJournal } from './nature_spirit';

test('the furthest line of the journal decides', () => {
    let text = '';
    for (const [line, step] of [
        ['I can start this quest by speaking to Drezel', 'start'], ['I need to look for Filliman Tarlock in the Swamps', 'meet'], ["I can't really communicate with this spirit.", 'meet'],
        ["I think I need to convince this poor fellow Tarlock that he's actually dead!", 'mirror'], ['Filliman is looking for his journal to help him plan', 'journal'], ['Filliman might need my help with his plan.', 'help'],
        ["Filliman gave me a 'bloom' spell but I need to be blessed at the temple", 'bless'], ["I've been blessed at the temple by Drezel. I need to collect 'something of nature.'", 'fungus'],
        ["I need to find 'Something with faith'", 'stones'], ['Filliman asked me to meet him in his grotto.', 'grotto'], ['Filliman asked me to get a silver sickle.', 'sickle'], ['I need to use the sickle to make the swamp bloom.', 'harvest'],
        ["Filliman said something about collecting 'natures bounty'.", 'harvest'], ["something about a 'druid pouch' perhaps this", 'pouch'], ['Filliman asked me to kill three ghasts.', 'ghasts'], ["I should tell Filliman that I've killed the three ghasts.", 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) { text += ` ${line}`; expect(readJournal(text)).toBe(step); }
    expect(() => readJournal('something else')).toThrow();
});
