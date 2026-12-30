import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './tai_bwo';

test('the journal decides', () => {
    let t = 'I have found the three sons of Timfraku: Tamayu Tinsay Tiadeche I need to convince them to return to the village. ';
    expect(readJournal('In Jungle Potion, Trufitus found Tai Bwo Wannai Village was safe to inhabit. To start this quest I must deliver the news')).toBe('start');
    expect(readJournal(t)).toBe('lubufu');
    expect(readJournal(t + 'Lubufu: I have given Lubufu 20 Karambwanji. Lubufu has offered to train me as his apprentice.')).toBe('lubufu');
    t += "Lubufu: I have accepted Lubufu's offer. ";
    expect(readJournal(t + 'Tiadeche: He will only return to the village once he has caught a Karambwan.')).toBe('tiadeche');
    t += 'Tiadeche: He has successfully caught a Karambwan. ';
    expect(readJournal(t + 'Tamayu: He will only return to the village once he has slain Shaikahan. He appears to be having difficulty in the hunt.')).toBe('tamayu');
    t += 'Tamayu: Tamayu has slain the Shaikahan! ';
    expect(readJournal(t + 'Tinsay: He requires burnt Jogre bones marinated in Karambwanji to ... repair the tribal statue with?')).toBe('tinsay');
    t += 'Tinsay: I have given him a burnt Jogre bones marinated in Karambwanji paste. ';
    expect(readJournal(t + 'I must take a Karambwan vessel to Tinsay and retrieve crafting instructions for Tiadeche.')).toBe('manual');
    expect(readJournal(t + 'I have taken a Karambwan vessel to Tinsay and have retrieved crafting instructions for Tiadeche.')).toBe('deliver');
    expect(readJournal(t + 'I have convinced them to return to the village. I must speak with Timfraku.')).toBe('finish');
    expect(readJournal('... do unspeakable things to Jogre bones. QUEST COMPLETE!')).toBe('done');
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 12000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 2; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
