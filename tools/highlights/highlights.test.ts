import { expect, test } from 'bun:test';
import type { Race } from '../../bots/race/racer';
import { diff } from './events';
import { chests, demons, teamKills, UNIQUES } from './kills';
import { NEWS, raceResult } from './news';
import { PERSONAS } from './personas';
import { leak } from './public';
import { decode, level, objIds, objNames, questList, RARE, type Bot } from './save';

// bun test ./tools/highlights
const bot = (o: Partial<Bot> = {}): Bot => ({ xp: { Slayer: 0 }, levels: { Slayer: 1 }, quests: [], rares: {}, coins: 0, counts: {}, ...o });

test('reports only what changed, best first', () => {
    const a = { sam: bot({ rares: { 'Dragon med helm': 1 }, coins: 900_000, counts: { kbd: 5 } }) };
    const b = { sam: bot({ xp: { Slayer: 5000 }, levels: { Slayer: 20 }, quests: ['Dragon Slayer'], rares: { 'Dragon med helm': 1, 'Abyssal whip': 1 }, coins: 1_200_000, counts: { kbd: 7 } }) };
    expect(diff(a, b).map(e => [e.kind, e.what, e.n])).toEqual([['rare', 'Abyssal whip', 1], ['quest', 'Dragon Slayer', 1], ['level', 'Slayer', 20], ['coins', 'coins', 1e6], ['kills', 'kbd', 2], ['grind', 'Slayer', 5000]]);
    expect(diff(b, b)).toEqual([]);
});
test('a counter that was reset is not an achievement', () => expect(diff({ sam: bot({ counts: { kbd: 353 } }) }, { sam: bot({ counts: { kbd: 2 } }) })).toEqual([]));
test('level curve matches the server', () => { expect([level(0), level(465_340 - 10), level(465_340), level(9_984_580)]).toEqual([1, 54, 55, 99]); });
test('refuses a save layout it does not know', () => expect(() => decode(Buffer.from([0x20, 4, 0, 11]))).toThrow('version 11'));
test('rares', () => { expect(RARE.test('Shield left half')).toBe(true); for (const junk of ['Dragon bones', 'Dragon leather', 'Dragon scale dust']) expect(RARE.test(junk)).toBe(false); });
test('an item keeps the slot it is in', () => {
    // An empty save, then: worn, 6 slots, a 4151 in slot 3; inventory, 3 slots, 6,000 of 995 in slot 2.
    const head = Buffer.alloc(4 + 24 + 21 * 5 + 2); head.writeUInt16BE(10, 2);
    const big = Buffer.alloc(4); big.writeInt32BE(6000);
    const save = Buffer.concat([head, Buffer.from([2, 0, 94, 0, 6, 0, 0, 0, 0, 0, 0, 4152 >> 8, 4152 & 255, 1, 0, 0, 0, 0, 0, 93, 0, 3, 0, 0, 0, 0, 996 >> 8, 996 & 255, 255]), big]);
    const { worn, inv, bank } = decode(save);
    expect({ worn, inv, bank }).toEqual({ worn: [[3, 4151, 1]], inv: [[2, 995, 6000]], bank: [] });
});
test('abyssal demons: finished trips only, not Slayer tasks', () => {
    const log = ['=== slayer round 1', 'loot: Rune javelin', 'trip 1 over: task done | Slayer 48 (28440 xp) hp 49', '=== slayer round 2', 'loot: Rune med helm', 'trip 1 over: prayer low | 35 abyssal demons, 35 this round | hp 99',
        'loot: Abyssal whip', 'trip 2 over: whip | 21 abyssal demons, 56 this round | hp 99', 'loot: Coins'].join('\n');
    expect(demons(log)).toEqual({ kills: 56, loot: { 'Rune med helm': 1, 'Abyssal whip': 1 } });
});
test('barrows: only chests with something in them, without the blood runes it brought', () => {
    const log = ['588s through l into room 1,1 | hp 99 prayer 12 sharks 9', '600s CHEST: Coins x1856, Blood rune x100, Ahrims hood x1 | hp 99 prayer 23 sharks 9', '=== run 2 of 10 ===', '580s CHEST: Coins x44 | hp 80 prayer 5 sharks 2', '90s CHEST: nothing, The chest is empty. | hp 9 prayer 0 sharks 0'].join('\r\n');
    expect(chests(log)).toEqual({ kills: 2, loot: { Coins: 1900, 'Ahrims hood': 1 } });
    expect(chests(`${log}\r\n${log.replaceAll('\r', '')}`).kills).toBe(2);
});
test('the queen: deaths added up, drill coins and own arrows left out', () => {
    expect(teamKills({ kills: 11, deaths: { a: 1, b: 2 }, loot: { Coins: 240, 'Rune arrow': 413, 'Adamant arrow': 15, 'Rune chainbody': 2 } })).toEqual({ kills: 11, deaths: 3, loot: { 'Rune chainbody': 2 } });
});
test('every unique is an item in the game, and Barrows has its 24', () => {
    const names = objNames(), ids = objIds(names), all = Object.values(UNIQUES).flat().map(u => names.get(ids.get(u)!));
    expect(all.every(Boolean)).toBe(true);
    expect([UNIQUES['Barrows chests']!.length, new Set(all).size]).toEqual([24, 29]);
    expect(all).toContain('Veracs plateskirt');
});
test('a race is news only once all three are done', () => {
    const r = (model: string, coins: number) => ({ model, coins, start: 0, end: 4.08 * 36e5, deaths: 0, levels: { Mining: 74, Attack: 1 } }) as unknown as Race;
    const all = [r('haiku', 25), r('opus', 15156), r('sonnet', 28)];
    expect(raceResult('race5', all, 36e5)).toBeUndefined();
    expect(raceResult('race5', all.slice(1), 1e12)).toBeUndefined();
    const post = raceResult('race5', all, 1e12)!;
    expect([post.title, post.table!.rows[1]]).toEqual(['AI race 5: Opus wins with 15,156 coins', ['Sonnet', '28', '0', 'Mining 74']]);
});
test('every update has a known author, a real date and its own link', () => {
    for (const p of NEWS) expect([p.by! in PERSONAS, Number.isNaN(Date.parse(p.at))]).toEqual([true, false]);
    expect(new Set(NEWS.map(p => p.id)).size).toBe(NEWS.length);
});
test('nothing private goes online', () => {
    for (const bad of ['PASSWORD=x', 'http://localhost:3000', 'C:\\Users', 'me@example.com']) expect(leak(bad)).toBeTruthy();
    expect(leak('Samherb, https://youtu.be/x, @media(max-width:9px)')).toBeUndefined();
});

test('all 77 quests are counted, and none is done on a new character', () => {
    const quests = questList();
    expect(new Set(quests.map(q => q.name)).size).toBe(77);
    expect([quests[0]!.name, quests.filter(q => q.free).length, quests.at(-1)!.name]).toEqual(["Black Knights' Fortress", 19, "Witch's House"]);
    expect(quests.filter(q => q.isDone(new Map()) || q.isStarted(new Map()))).toEqual([]);
});
