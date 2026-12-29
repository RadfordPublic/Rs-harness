import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { spot as p, walkable } from '../shared/route';
import { CAMP, CLUE, IORWERTH, LOC, WEST, readJournal, west } from './regicide';
import { AT, PITS } from './underground_pass';

const pack = (kind: string) => new Map(readFileSync(`${import.meta.dir}/../../server/content/pack/${kind}.pack`, 'latin1').split(/\r?\n/).map(l => l.split('=') as [string, string]).map(([id, n]) => [n, Number(id)]));

test('there is a way from the cave mouth to Lord Iorwerth, and from any stop on it', () => {
    expect(WEST.flatMap(c => [c.a, c.b].filter(s => !walkable(s)).map(s => `${c.id} ${c.x},${c.z}: ${s.x},${s.z}`))).toEqual([]);
    const way = west(AT.entry, CAMP)!;
    expect(way).not.toBeNull();
    console.log(way.map(w => `${w.via.id}@${w.from.x},${w.from.z}`).join(' '));
    for (const w of way) expect(west(w.to, CAMP)).not.toBeNull();
    for (const out of [p(2209, 3201), p(2209, 3205), p(2267, 3201), p(2267, 3205)]) expect(west(out, CAMP)).not.toBeNull();   // where the pits let him out
    expect(west(p(2437, 3315), CAMP)).toBeNull();   // outside the cave he has to pack first
}, 60_000);

test('a pit is always jumped from the edge he stands at', () => {
    const pits = WEST.filter(c => c.id === LOC.pit);
    expect(pits.length).toBe(4);
    for (const c of pits) expect(Math.abs(c.a.z - c.z)).toBe(1);
});

test('the journal', () => {
    expect(readJournal('King Lathas will send word when I can start this quest.')).toBe('wait');
    expect(readJournal('A courier has given me a message. I have been sent for by King Lathas.')).toBe('king');
    expect(readJournal('A courier has given me a message. King Lathas has asked me to re-enter the underground pass.')).toBe('west');
    expect(() => readJournal('nonsense')).toThrow();
});

test('ids are the server\'s', () => {
    const loc = pack('loc'), l = { templeDoor: 'upass_templedoor_closed_right', well: 'regicide_voyage_temple_well1', templeExit: 'regicide_voyage_temple_exit', pit: 'regicide_pitfall_side', spring: 'regicide_trap_woodspring', log: 'regicide_logbalance1_start' };
    for (const [k, n] of Object.entries(l)) expect([k, loc.get(n)]).toEqual([k, (LOC as any)[k]]);
    expect(PITS[1]!.holds).toBe(loc.get('regicide_trap_hand_holds')!);
    expect(pack('npc').get('lord_iorwerth')).toBe(IORWERTH);
    expect(pack('obj').get('trail_clue_hard_riddle018')).toBe(CLUE);
});
