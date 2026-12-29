import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { plain } from '../shared/quest';
import { ITEM, LOC, NPC, JOURNAL, missing, placeFor, readJournal, where } from './plague_city';

const CONTENT = `${import.meta.dir}/../../server/content`;
const src = readFileSync(`${CONTENT}/scripts/quests/quest_elena/scripts/elena_journal.rs2`, 'latin1');
const pack = (kind: string) => new Map(readFileSync(`${CONTENT}/pack/${kind}.pack`, 'latin1').split(/\r?\n/).map(l => l.split('=') as [string, string]).map(([id, n]) => [n, Number(id)]));

/** The page as the server builds it for one stage. */
function page(stage: number) {
    const c = new Map([...readFileSync(`${CONTENT}/scripts/quests/quest_elena/configs/quest_elena.constant`, 'latin1').matchAll(/^\^(\w+) = (\d+)\s*$/gm)].map(m => [m[1]!, Number(m[2])]));
    c.set('elena_complete', 29);
    if (stage === 0) return plain(src.match(/\$text = "(@dbl@I can start.*?)"/)![1]!);
    const js = src.slice(src.indexOf('$text = "@str@I\'ve spoken to Edmond, he')).replace(/~quest_journal.*/s, '').replace(/append\(\$text, ("(?:[^"\\]|\\.)*")\)/g, '$text + $1').replace(/\^(\w+)/g, (_, n) => String(c.get(n)))
        .replace(/%elenaquest = /g, 'q == ').replace(/%elenaquest/g, 'q').replace(/ \| q/g, ' || q');
    return plain(new Function('q', `let $text; ${js}; return $text;`)(stage));
}

test('the journal at every stage, as the server writes it', () => {
    const want: Record<number, string> = { 0: 'start', 1: 'alrena', 2: 'plan', 3: 'water', 4: 'water', 5: 'water', 6: 'water', 7: 'dig', 8: 'rope', 9: 'pull', 10: 'jethick', 20: 'ted', 21: 'ted', 22: 'milli', 23: 'door', 24: 'office', 25: 'office', 26: 'cure', 27: 'elena', 28: 'reward', 29: 'done', 30: 'done' };
    for (const [stage, step] of Object.entries(want)) expect([stage, readJournal(page(Number(stage)))]).toEqual([stage, step as any]);
    expect(() => readJournal('nonsense')).toThrow();
});

test('what to bring', () => {
    const none = () => false;
    expect(missing('start', none).sort()).toEqual([ITEM.spade, ITEM.berries, ITEM.rope, ITEM.cure, ITEM.bucket].sort());
    expect(missing('rope', none).sort()).toEqual([ITEM.rope, ITEM.cure].sort());
    expect(missing('elena', none)).toEqual([]);
});

test('places', () => {
    expect([where({ x: 2529, z: 3304 }), where({ x: 2566, z: 3331 }), where({ x: 2562, z: 9737 }), where({ x: 2530, z: 9703 }), where({ x: 2537, z: 9670 })]).toEqual(['west', 'east', 'sewer', 'sewer', 'cellar']);
    expect([placeFor('water'), placeFor('rope'), placeFor('jethick'), placeFor('elena'), placeFor('reward')]).toEqual(['east', 'sewer', 'west', 'west', 'east']);
});

test('ids are the server\'s', () => {
    const obj = pack('obj'), loc = pack('loc'), npc = pack('npc');
    const o = { berries: 'dwellberries', water: 'bucket_water', bucket: 'bucket_empty', spade: 'spade', rope: 'rope', dust: 'chocolate_dust', bar: 'chocolate_bar', snape: 'snape_grass', milk: 'bucket_milk', choc: 'chocolaty_milk', pestle: 'pestle_and_mortar', coins: 'coins', law: 'lawrune', air: 'airrune', cure: 'hangover_cure', scroll: 'ardougnescroll', mask: 'gasmask', key: 'elenakey', book: 'turnip_book', picture: 'elena_picture', warrant: 'warrant' };
    for (const [k, n] of Object.entries(o)) expect([k, obj.get(n)]).toEqual([k, (ITEM as any)[k]]);
    const l = { pile: 'plaguemudpile', pipe: 'plaguesewerpipe', holeShut: 'plaguemanholeclosed', holeOpen: 'plaguemanholeopen', sink: 'sink2', tedDoor: 'rehnisondoorshut', up: 'rehnisonstairs', down: 'rehnisonstairstop', plagueDoor: 'loc_2535', barrel: 'plaguekeybarrel', cellar: 'plaguehousestairsdown', cellarUp: 'plaguehousestairsup', cell: 'elenagateshut', railing: 'mcgruborlooserailing' };
    for (const [k, n] of Object.entries(l)) expect([k, loc.get(n)]).toEqual([k, (LOC as any)[k]]);
    for (const [k, n] of Object.entries({ edmond: 'edmond', alrena: 'alrena', jethick: 'jethick', ted: 'ted_rehnison', milli: 'milli', clerk: 'clerk', bravek: 'bravek', elena: 'elenap', cow: 'cow' })) expect([k, npc.get(n)]).toEqual([k, (NPC as any)[k]]);
    expect(pack('interface').get('questlist:elena')).toBe(JOURNAL);
});
