import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { plain } from '../shared/quest';
import { AMULETS, AT, BADGES, CROSSINGS, ITEM, LOC, NPC, ORBS, missing, readJournal, route, rows } from './underground_pass';
import { spot as p, walkable, type Spot } from '../shared/route';

const CONTENT = `${import.meta.dir}/../../server/content`, QUEST = `${CONTENT}/scripts/quests/quest_upass`;
const pack = (kind: string) => new Map(readFileSync(`${CONTENT}/pack/${kind}.pack`, 'latin1').split(/\r?\n/).map(l => l.split('=') as [string, string]).map(([id, n]) => [n, Number(id)]));

/** The page as the server builds it for one stage and one set of progress bits. */
function page(stage: number, bits: string[] = []) {
    const c = new Map([...readFileSync(`${QUEST}/configs/quest_upass.constant`, 'latin1').matchAll(/^\^(\w+) = (\d+)\s*$/gm)].map(m => [m[1]!, Number(m[2])]));
    c.set('upass_complete', 10); c.set('true', 1); c.set('false', 0);
    const js = readFileSync(`${QUEST}/scripts/upass_journal.rs2`, 'latin1').split('[proc,')[0]!.replace(/^\[if_button.*$/m, '').replace(/\/\/.*$/gm, '')
        .replace(/def_string \$n = .*;/, '').replace('def_string $x;', 'let $x = "";').replace(/def_int /g, 'let ').replace(/append\(\$x, /g, '($x + ').replace(/~quest_journal\(\$n, \$x\);/g, 'return $x;')
        .replace(/~has_fire_arrow_parts = false/g, 'true').replace(/testbit\(%ibanmulti, \^(\w+)\)/g, 'bit("$1")').replace(/%upass/g, 'q').replace(/\^(\w+)/g, (_, n) => String(c.get(n)))
        .replace(/if \(([\s\S]*?)\) \{/g, (_, t) => `if (${t.replace(/([^<>=!])=([^=])/g, '$1==$2').replace(/ & /g, ' && ').replace(/ \| /g, ' || ')}) {`);
    return plain(new Function('q', 'bit', js)(stage, (b: string) => Number(bits.includes(b))));
}
const PARTS = { blood: 'upass_blood_on_doll', dove: 'upass_dove_on_doll', ashes: 'upass_ashes_on_doll', shadow: 'upass_shadow_on_doll' };

test('the journal at every stage, as the server writes it', () => {
    const want: [number, string[], string][] = [[0, [], 'king'], [0, ['upass_started_bit'], 'koftik'], [1, [], 'orbs'], [2, [], 'orbs'], [2, ['upass_read_journal_of_randas'], 'orbs'], [3, [], 'unicorn'], [4, [], 'unicorn'], [4, ['upass_read_well_inscription'], 'badges'],
        [5, [], 'nilhoof'], [5, ['upass_koftik_gone_insane'], 'nilhoof'], [6, [], 'doll'], [7, [], 'parts'], [7, [PARTS.blood], 'parts'], [7, Object.values(PARTS), 'iban'], [8, Object.values(PARTS), 'iban'], [9, [], 'report'], [10, [], 'done']];
    for (const [stage, bits, step] of want) expect([stage, bits, readJournal(page(stage, bits))]).toEqual([stage, bits, step as any]);
    for (const [part, bit] of Object.entries(PARTS)) { expect(missing(page(7, [bit]))).not.toContain(part as any); expect(missing(page(7, [bit])).length).toBe(3); }
    expect(missing(page(7)).length).toBe(4);
});

test('both ends of every crossing can be stood on', () => {
    expect(CROSSINGS.flatMap(c => [c.a, c.b].filter(s => !walkable(s)).map(s => `${c.id} ${c.x},${c.z}: ${s.x},${s.z}`))).toEqual([]);
}, 60_000);

test('there is a way for every leg of the quest', () => {
    const [d1, d2, d3] = AT.demons as [Spot, Spot, Spot], pre = p(2412, 9605), post = p(2387, 9605);
    const legs: [string, Spot, Spot][] = [['bridge', AT.entry, AT.koftikBridge], ['plank', AT.entry, AT.plank], ['orb1', AT.plank, p(2383, 9668)], ['orb2', p(2383, 9668), p(2386, 9677)], ['orb3', p(2386, 9677), p(2385, 9685)], ['orb4', p(2385, 9685), p(2416, 9698)],
        ['furnace', p(2416, 9698), AT.furnace], ['well', AT.furnace, AT.well], ['pipe', p(2423, 9660), p(2419, 9605)], ['cage', pre, AT.cage], ['horn', post, AT.horn], ['blood well', AT.horn, AT.bloodWell], ['paladins', AT.bloodWell, AT.paladins],
        ['temple door', AT.bloodWell, p(2173, 4725, 1)], ['nilhoof', p(2173, 4725, 1), AT.nilhoof], ['cat', AT.nilhoof, AT.cat], ['witch', AT.cat, AT.witch], ['demon 1', AT.witch, d1], ['demon 2', d1, d2], ['demon 3', d2, d3], ['chest', d3, AT.chest],
        ['dove', AT.chest, AT.dove], ['kalrag', AT.dove, AT.kalrag], ['bucket', AT.kalrag, AT.bucket], ['barrel', AT.bucket, AT.barrel], ['tomb', AT.barrel, AT.tomb], ['monks', AT.tomb, AT.monks], ['iban', AT.monks, AT.ibanDoor], ['out of the pit', p(2477, 9677), AT.furnace]];
    const got = legs.map(([n, a, b]) => [n, route(a, b)] as const);
    for (const [n, r] of got) console.log(n, r?.map(c => `${c.via.id}@${c.from.x},${c.from.z}`).join(' ') ?? 'NO WAY');
    expect(got.filter(([, r]) => !r).map(([n]) => n)).toEqual([]);
    expect(route(pre, AT.bloodWell)).toBeNull();   // the unicorn step tells the two sides of the cage apart by this
});

test('the grid: neighbouring rows only, never a known trap', () => {
    expect(rows(undefined, new Set())).toHaveLength(5);
    expect(rows(0, new Set([1]))).toEqual([0]);
    expect(rows(4, new Set([4, 3]))).toEqual([]);
});

test('ids are the server\'s', () => {
    const obj = pack('obj'), loc = pack('loc'), npc = pack('npc');
    const o = { coins: 'coins', law: 'lawrune', air: 'airrune', shark: 'shark', bow: 'shortbow', arrow: 'bronze_arrow', cloth: 'damp_cloth', unlit: 'unlitarrow', lit: 'litarrow', tinder: 'tinderbox', rope: 'rope', spade: 'spade', plank: 'woodplank', railing: 'caverailing', horn: 'cave_unicorn_horn', cat: 'cavewitchcat', doll: 'ibandoll', bucket: 'bucket_empty', brew: 'upassdwarfbrew', ashes: 'ibans_ashes', dove: 'ibansdove', shadow: 'ibansshadow', robeTop: 'zamrobetop', robeBottom: 'zamrobebottom' };
    for (const [k, n] of Object.entries(o)) expect([k, obj.get(n)]).toEqual([k, (ITEM as any)[k]]);
    expect(ORBS).toEqual([1, 2, 3, 4].map(i => obj.get(`caveorb${i}`)!)); expect(BADGES).toEqual([1, 2, 3].map(i => obj.get(`paladinbadge${i}`)!)); expect(AMULETS).toEqual(['othainian', 'doomion', 'holthion'].map(n => obj.get(`${n}_amulet`)!));
    const l = { mouth: 'upass_caveentrance2', cityGate: 'ardougnewalldoor_left', rock: 'rockslide2_obstacle_upass', rope: 'oldbridge_guiderope', swing: 'loc_2276', lever: 'portcullis_lever_up', spear: 'upass_speartrap', spring: 'upass_double_springtrap_trigger', holds: 'upass_grilltrap_hand_holds', furnace: 'furnace_upass', orbTrap: 'upass_logtrap_trigger', well: 'cave_well', cell: 'cave_railings2', mud: 'upass_mud', ledge: 'upass_ledge', railings: 'cave_railings5', cage: 'cave_railings3', pipe: 'upass_pipe6', horn: 'unicorncage_destroyed_upass', unicornDoor: 'upass_unicorn_doorl', bloodWell: 'bloodwell_upass', templeDoor: 'cavetempledoor2l', down: 'cavewalltunnel_upass_down', up: 'cavewalltunnel_upass_up', bridge1: 'bridgecollapsed1', bridge2: 'bridgecollapsed2', witchDoor: 'cavewitch_door', witchChest: 'cavewitchchest', witchChestOpen: 'cavewitchchestopen', dove: 'upass_cage_dummy', chest: 'upassshutchest1', barrel: 'upassdwarfbrewbarrel', tomb: 'ibantomb_left', ibanDoor: 'upass_templedoor_closed_left', pit: 'cave_temple_altar', castleUp: 'stairs' };
    for (const [k, n] of Object.entries(l)) expect([k, loc.get(n)]).toEqual([k, (LOC as any)[k]]);
    const n = { aemad: 'aemad', lathas: 'kinglathas', koftik: 'caveguide1', koftikBridge: 'caveguide2', koftikEnd: 'caveguide5', boulder: 'boulder_upass', nilhoof: 'upassdwarf1', cat: 'cavewitchcat', kalrag: 'kalrag', monk: 'ibanmonk' };
    for (const [k, name] of Object.entries(n)) expect([k, npc.get(name)]).toEqual([k, (NPC as any)[k]]);
    expect([...NPC.paladins, ...NPC.demons]).toEqual(['upass_paladin1', 'upass_paladin2', 'upass_paladin3', 'othainian', 'doomion', 'holthion'].map(n => npc.get(n)!));
});
