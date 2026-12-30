import { expect, test } from 'bun:test';
import { spot as p, walkable } from '../shared/route';
import { CAMP } from './regicide';
import { AT, COAL, UNDERGROWTH, after, before, readJournal } from './regicide_quest';
import { AT as PASS } from './underground_pass';

test('every place in the elf lands can be reached when the quest sends him there', () => {
    expect(UNDERGROWTH.flatMap(c => [c.a, c.b]).filter(s => !walkable(s))).toEqual([]);
    const ways = (route: typeof before, spots: (typeof CAMP)[]) => { for (const s of spots) for (const from of [PASS.entry, CAMP, AT.tracker]) expect([s.x, s.z, route(from, s) !== null]).toEqual([s.x, s.z, true]); };
    ways(before, [CAMP, AT.tracker, AT.prints, AT.loom, AT.barrels, AT.rabbits, AT.tar, AT.sulphur]);
    ways(after, [CAMP, AT.tracker, AT.guard, AT.campGate, AT.inCamp, AT.catapult]);
    expect(before(CAMP, AT.guard)).toBeNull();
    expect(after(p(2615, 3332), CAMP)).toBeNull();   // outside he has to pack first
    for (const s of [AT.still, AT.furnace, AT.rocks, AT.range, AT.arianwyn, AT.varrock]) expect([s.x, s.z, walkable(s)]).toEqual([s.x, s.z, true]);
}, 120_000);

// regicide_fractionalizing_still.rs2, one tick at a time: is there naphtha before the coal runs out?
function still(period: number, phase: number, late: number) {
    let temp = 0, heat = 0, total = 0;
    for (let t = 0; t < COAL.at(-1)! + late + 6; t++) {
        temp += 60 * COAL.filter((c, i) => c + Math.round(late * i / COAL.length) === t).length;
        if ((t + phase) % period) continue;
        const add = (n: number) => { heat = Math.max(0, heat + n); if (heat > 12) throw new Error('overheated'); };
        if (temp === 0) add(-1);
        if (temp > 80) add(2);
        if (temp === 80) add(-1); else if (temp > 50) add(1);
        temp = Math.max(0, temp - (temp > 0 ? 5 + 6 * heat : 0));
        if (heat >= 6 && heat <= 11) total += 2;
        if (total >= 26) return true;
    }
    return false;
}
test('the coal goes in at the right moments, whatever the still is up to', () => {
    for (const phase of [0, 1]) for (let late = 0; late < 10; late++) expect([phase, late, still(2, phase, late)]).toEqual([phase, late, true]);
});

test('the journal', () => {
    const lines: [string, string][] = [
        ['A courier has given me a message. King Lathas has asked me to re-enter the underground pass.', 'scouts'], ['I have met a elvish scout party, who said I should go see Lord Iorwerth.', 'iorwerth'],
        ["Lord Iorwerth has offered the help of one of his trackers , who I'm to meet with. The tracker didn't trust me and asked for some proof", 'tracker'],
        ['After proving that I was not a bandit the tracker has offered his help. He has told me to search the west side of the camp', 'prints'], ['I have found some tracks leading off into the undergrowth', 'signs'],
        ['I asked the tracker about the tracks, he told me of signs to look for and how to pass', 'guard'], ['Pushing my way through the undergrowth I encountered a soldier', 'camp'], ['I have found the camp of King Tyras hidden in the woods', 'book'],
        ['Lord Iorwerth has given me a book . It may be of help.', 'bomb'], ['The catapult provided a great way to deliver my gift', 'report'], ['He also mentioned a pass over the mountains.', 'arianwyn'], ['When returning home I met an elf who showed me the truth', 'king'], ['QUEST COMPLETE!', 'done'],
    ];
    let page = '';
    for (const [line, step] of lines) { page += ` ${line}`; expect(readJournal(page)).toBe(step as any); }
    expect(() => readJournal('King Lathas will send word when I can start this quest.')).toThrow();
});
