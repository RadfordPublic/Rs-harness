import { expect, test } from 'bun:test';
import { diff } from './events';
import { bestOf } from './public';
import { decode, level, RARE, type Bot } from './save';

// bun test ./tools/highlights
const bot = (o: Partial<Bot> = {}): Bot => ({ xp: { Slayer: 0 }, levels: { Slayer: 1 }, quests: [], rares: {}, coins: 0, counts: {}, ...o });

test('reports only what changed, best first', () => {
    const a = { sam: bot({ rares: { 'Dragon med helm': 1 }, coins: 900_000, counts: { kbd: 5 } }) };
    const b = { sam: bot({ xp: { Slayer: 5000 }, levels: { Slayer: 20 }, quests: ['Dragon Slayer'], rares: { 'Dragon med helm': 1, 'Abyssal whip': 1 }, coins: 1_200_000, counts: { kbd: 7 } }) };
    expect(diff(a, b).map(e => [e.kind, e.what, e.n])).toEqual([['rare', 'Abyssal whip', 1], ['quest', 'Dragon Slayer', 1], ['level', 'Slayer', 20], ['coins', 'coins', 1e6], ['kills', 'kbd', 2], ['grind', 'Slayer', 5000]]);
    expect(diff(b, b)).toEqual([]);
});
test('the website reel merges a skill that levelled twice', () => {
    const ev = (from: number, n: number) => ({ events: [{ bot: 'sam', kind: 'level' as const, what: 'Slayer', from, n }] });
    expect(bestOf({ sam: bot() }, [ev(29, 45), ev(1, 29)]).filter(e => e.kind === 'level')).toMatchObject([{ from: 1, n: 45 }]);
});
test('a counter that was reset is not an achievement', () => expect(diff({ sam: bot({ counts: { kbd: 353 } }) }, { sam: bot({ counts: { kbd: 2 } }) })).toEqual([]));
test('level curve matches the server', () => { expect([level(0), level(465_340 - 10), level(465_340), level(9_984_580)]).toEqual([1, 54, 55, 99]); });
test('refuses a save layout it does not know', () => expect(() => decode(Buffer.from([0x20, 4, 0, 11]))).toThrow('version 11'));
test('rares', () => { expect(RARE.test('Shield left half')).toBe(true); for (const junk of ['Dragon bones', 'Dragon leather', 'Dragon scale dust']) expect(RARE.test(junk)).toBe(false); });
