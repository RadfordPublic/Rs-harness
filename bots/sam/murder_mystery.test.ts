import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { next, SUSPECTS, THREADS } from './murder_mystery';

const pack = (kind: string) => new Map(readFileSync(new URL(`../../server/content/pack/${kind}.pack`, import.meta.url), 'utf8').split(/\r?\n/).map(l => l.split('=') as [string, string]));

test("each suspect has their own barrel, silver and print, by the server's own names", () => {
    const obj = pack('obj'), npc = pack('npc'), loc = pack('loc'), silver = ['necklace', 'cup', 'bottle', 'book', 'needle', 'pot'];
    SUSPECTS.forEach((s, i) => expect([npc.get(`${s.npc}`), loc.get(`${s.barrel}`), obj.get(`${s.silver}`), obj.get(`${s.dusted}`), obj.get(`${s.print}`)])
        .toEqual([`${s.name.toLowerCase()}_sinclair`, `murderbarrel${'abcdef'[i]}`, `murder${silver[i]}`, `murder${silver[i]}dust`, `murderfingerprint${'abcdef'[i]}`]));
    expect(Object.values(THREADS).flat().sort()).toEqual(SUSPECTS.map(s => s.name));
});
test('the journal and the matched print say what comes next', () => {
    const begun = 'Lord Sinclair, a prominent nobleman, had been horribly murdered at his mansion.';
    expect([next('I can start this quest by speaking', false), next(begun, false), next(begun, true), next(`${begun} I have indisputable evidence of who`, true), next('QUEST COMPLETE!', false)]).toEqual(['start', 'prints', 'poison', 'guard', 'done']);
});
