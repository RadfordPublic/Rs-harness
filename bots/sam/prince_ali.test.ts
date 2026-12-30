import { expect, test } from 'bun:test';
import { readJournal } from './prince_ali';

test('the journal says what comes next, even with the older lines still on the page', () => {
    const old = 'Prince Ali has been kidnapped but luckily the spy Leela has found he is being held near draynor village. I will need to disguise the Prince and tie up his captor to free him from their clutches. ';
    expect(readJournal('I can start this quest by speaking to Hassan in Al-Kharid Palace.')).toBe('start');
    expect(readJournal('I started this quest by speaking to Hassan in Al-Kharid Palace. He told me I should speak to Osman the spy master. I should go and speak to Osman for details on the quest.')).toBe('osman');
    expect(readJournal(`${old}To do this I should: Talk to Leela near Draynor Village for advice`)).toBe('disguise');
    expect(readJournal(`${old}Before I can free Prince Ali, I need to deal with the Guard.`)).toBe('guard');
    expect(readJournal(`${old}The last thing I need to do is deal with Lady Keli.`)).toBe('keli');
    expect(readJournal(`${old}I can now free Prince Ali. I'll need to make sure I give him his disguise when I do.`)).toBe('prince');
    expect(readJournal(`${old}I should return to Hassan to claim my reward.`)).toBe('finish');
    expect(readJournal(`I should go and speak to Osman for details on the quest. ${old}QUEST COMPLETE!`)).toBe('done');
});
