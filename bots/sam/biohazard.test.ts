import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { plain } from '../shared/quest';
import { AT, ITEM, JOURNAL, LOC, NPC, isWest, mayTeleport, readJournal } from './biohazard';

const CONTENT = `${import.meta.dir}/../../server/content`, QUEST = `${CONTENT}/scripts/quests/quest_biohazard`;
const src = readFileSync(`${QUEST}/scripts/biohazard_journal.rs2`, 'latin1');
const pack = (kind: string) => new Map(readFileSync(`${CONTENT}/pack/${kind}.pack`, 'latin1').split(/\r?\n/).map(l => l.split('=') as [string, string]).map(([id, n]) => [n, Number(id)]));

/** The page as the server builds it for one stage. */
function page(stage: number, holding = false) {
    const c = new Map([...readFileSync(`${QUEST}/configs/quest_biohazard.constant`, 'latin1').matchAll(/^\^(\w+) = (\d+)\s*$/gm)].map(m => [m[1]!, Number(m[2])]));
    c.set('biohazard_complete', 16);
    if (stage === 0) return plain(src.match(/\$text = "(@dbl@I can start.*?)"/)![1]!);
    const js = src.slice(src.indexOf('$text = "@str@I\'ve spoken to Elena, the')).replace(/~quest_journal.*/s, '').replace(/append\(\$text, ("(?:[^"\\]|\\.)*")\)/g, '$text + $1').replace(/inv_total\(\w+, \w+\)/g, holding ? '1' : '0')
        .replace(/\^(\w+)/g, (_, n) => String(c.get(n))).replace(/%biohazard = /g, 'q == ').replace(/%biohazard/g, 'q');
    return plain(new Function('q', `let $text; ${js}; return $text;`)(stage));
}

test('the journal at every stage, as the server writes it', () => {
    const want: Record<number, string> = { 0: 'start', 1: 'jerico', 2: 'feed', 3: 'pigeons', 4: 'cross', 5: 'stew', 6: 'crate', 7: 'return', 10: 'chemist', 12: 'guidor', 14: 'report', 15: 'king', 16: 'done' };
    for (const [stage, step] of Object.entries(want)) for (const holding of [false, true]) expect([stage, readJournal(page(Number(stage), holding))]).toEqual([stage, step as any]);
    expect(() => readJournal('nonsense')).toThrow();
});

test('no teleport while he carries the sample', () => {
    expect(['return', 'chemist', 'guidor'].some(s => mayTeleport(s as any))).toBe(false);
    expect(mayTeleport('report')).toBe(true);
});

test('either side of the wall', () => {
    expect([AT.kilron, AT.apple, AT.nurse, AT.hq].every(isWest)).toBe(true);
    expect([AT.omart, AT.tower, AT.elena, AT.jerico, AT.castle].some(isWest)).toBe(false);
});

test('ids are the server\'s', () => {
    const obj = pack('obj'), loc = pack('loc'), npc = pack('npc');
    const o = { coins: 'coins', law: 'lawrune', air: 'airrune', shark: 'shark', feed: 'birdfeed', pigeons: 'pigeons', apple: 'rottenapples', gown: 'doctor_gown', key: 'mournerkeytw', distillator: 'distillator', honey: 'liquid_honey', broline: 'sulphuric_broline', ethenea: 'ethenea', sample: 'plaguesample', paper: 'touch_paper', priestTop: 'priest_gown', priestBottom: 'priest_robe' };
    for (const [k, n] of Object.entries(o)) expect([k, obj.get(n)]).toEqual([k, (ITEM as any)[k]]);
    const l = { feedShut: 'jericoscupboardshut', feedOpen: 'jericoscupboardopen', tower: 'biowatchtower', fence: 'mournerstewfence', cauldron: 'mournercauldron', gownShut: 'bionursescupboardshut', gownOpen: 'bionursescupboardopen', hqDoor: 'mournerstewdoor', hqUp: 'spiralstairs', hqDown: 'spiralstairstop', sickDoor: 'mournerstewdoorup', gateL: 'mournerquaters_gatel', gateR: 'mournerquaters_gater', crate: 'mournercrateup', guidorDoor: 'guidordoor', castleUp: 'stairs', varrockGate: 'guidorgatelclosed' };
    for (const [k, n] of Object.entries(l)) expect([k, loc.get(n)]).toEqual([k, (LOC as any)[k]]);
    const n = { elena: 'elena2', jerico: 'jerico', omart: 'omart', kilron: 'kilron', sick: 'mournerstew2', chemist: 'chemist', chancy: 'gambler1', hops: 'drunk1', vinci: 'artist1', chancy2: 'gambler2', hops2: 'drunk2', vinci2: 'artist2', guidor: 'guidor', lathas: 'kinglathas', robes: 'tailorp' };
    for (const [k, v] of Object.entries(n)) expect([k, npc.get(v)]).toEqual([k, (NPC as any)[k]]);
    expect(pack('interface').get('questlist:biohazard')).toBe(JOURNAL);
});
