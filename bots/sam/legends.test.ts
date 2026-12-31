import { describe, expect, test } from 'bun:test';
import { router, spot as p, walkable, type Spot } from '../shared/route';
import { AT, GEMS, WAYS, beside, caves, jungle, readJournal } from './legends';
import { once } from '../shared/quest';

describe("Legends' Quest", () => {
    test('every obstacle has open ground on both sides', () => {
        expect(WAYS.flatMap(w => [w.a, w.b]).filter(s => !walkable(s)).map(s => `${s.x},${s.z}`)).toEqual([]);
    }, 60_000);
    test('no obstacle can simply be walked through', () => {
        expect(WAYS.filter(w => caves(w.a, w.b)?.length === 0).map(w => w.id)).toEqual([]);
    }, 60_000);
    test('he can get to everything in the caves and back out', () => {
        const spots: [string, Spot][] = [['shaman', AT.shaman], ['book', AT.gems], ['top', AT.top], ['hat', AT.hat], ['furnace', AT.furnace], ['eye', AT.eye], ['recess', AT.recess], ['boulder', AT.boulder], ['tojalon', p(2393, 4713)], ['senay', p(2404, 4712)], ['devere', p(2417, 4700)]];
        for (const [name, s] of spots) { expect([name, caves(AT.mouth, s) !== null]).toEqual([name, true]); expect([name, caves(s, AT.mouth) !== null]).toEqual([name, true]); }
        // next to each gem rock, which he can't stand on himself
        for (const [gem, r] of GEMS) expect([gem, !!beside(r)]).toEqual([gem, true]);
    }, 60_000);
    test('the open part of the jungle holds together, so the bowl never has to go through undergrowth', () => {
        const walk = router([], jungle);
        for (const s of [AT.west, AT.middle, AT.east, AT.rocks, AT.pool, AT.evil, AT.soil]) expect(walk(p(2816, 2934), s)).toEqual([]);
    }, 60_000);
    test('the furthest line of the journal counts', () => {
        const old = 'I agreed to help Gujuo by freeing a Shaman. I used the book of binding to force the demon Nezikchened out of Ungadulu. I then slew the demon. ';
        expect(readJournal('To map the Kharazi Jungle I\'ll need:-. Papyrus Charcoal')).toBe('map');
        expect(readJournal('I need to get some Yommi tree seeds from Ungadulu.')).toBe('shaman');
        expect(readJournal('Ungadulu is acting weird and talking a lot of nonsense. I need to get some Yommi tree seeds from Ungadulu.')).toBe('flames');
        expect(readJournal('I have a blessed golden bowl, now I need some sacred water.')).toBe('bowl');
        expect(readJournal(`${old}I need to get some Yommi tree seeds from Ungadulu now that I have released him`)).toBe('seeds');
        expect(readJournal(`${old}I need to get some more sacred water in order for the Yommi tree to grow.`)).toBe('ask');
        expect(readJournal(`${old}I need to collect:- Snake weed Ardrigal.`)).toBe('heart');
        expect(readJournal(`${old}I made a glowing dragon heart stone. I need to find the source of the sacred water and collect some so I can grow a Yommi tree.`)).toBe('spirit');
        expect(readJournal(`${old}I can now try to grow a Yommi tree in order to make a Yommi tree totem pole.`)).toBe('plant');
        expect(readJournal(`${old}I've handed the totem pole and map over to Radimus.`)).toBe('train');
    });
    test('an answer used once is not given again', () => {
        const a = once(/source/i); expect([a.test('other'), a.test('the source'), a.test('the source')]).toEqual([false, true, false]);
    });
});
