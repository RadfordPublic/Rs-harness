import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { findLongPath } from '../../sdk/pathfinding';
import type { Pt } from '../shared/lib';
import { AT, ID, ITEM, LOC, next, readJournal, where, type Journal } from './watchtower';

// bun test ./bots/sam/watchtower.test.ts   (from rs-sdk/). The path map takes about 20 s to load.
const CONTENT = `${import.meta.dir}/../../server/content`;
const blank: Journal = { stage: 'tribes', og: 0, grew: 0, toban: 0, cake: 0 };
const holding = (...ids: number[]) => (id: number) => ids.includes(id);

test('the journal, in the server\'s own words', () => {
    const src = readFileSync(`${CONTENT}/scripts/quests/quest_itwatchtower/scripts/itwatchtower_journal.rs2`, 'latin1');
    /** The journal line holding `part`, as it shows on screen. It must be in the script. */
    const line = (part: string) => { const l = [...src.matchAll(/append\(\$x, "(.*?)"\)/g)].map(m => m[1]!.replace(/@\w{3}@|\|/g, '')).find(l => l.includes(part)); if (!l) throw new Error(`not in the journal: ${part}`); return l; };
    const tribes = line('deal with the tribal ogres');
    expect(readJournal(line('I can start this quest')).stage).toBe('none');
    expect(readJournal(line('find evidence')).stage).toBe('started');
    expect(readJournal(line('as evidence. I should')).stage).toBe('started');
    expect(readJournal(`I found some fingernails as evidence. I should take them to the Watchtower wizard. ${tribes}`)).toEqual(blank);
    expect(readJournal([tribes, line('Og wants me'), line('Grew wants me'), line('Toban wants')].join('  '))).toEqual({ ...blank, og: 1, grew: 1, toban: 1 });
    expect(readJournal([tribes, line("I have Og's"), line('give it to @dre@Grew'.replace(/@\w{3}@/g, '')), line('give them to Toban')].join(' '))).toEqual({ ...blank, og: 1, grew: 1, toban: 1 });
    expect(readJournal([tribes, line("returned Og's"), line('gave it to Grew'), line('gave the bones'), line('sign of friendship')].join(' '))).toEqual({ ...blank, og: 2, grew: 2, toban: 2 });
    expect(readJournal([tribes, line('north west guard.'), line('surprise gift')].join(' '))).toEqual({ ...blank, stage: 'inside', cake: 1 });
    expect(readJournal([tribes, line('north west guard.'), line('guard a rock cake')].join(' '))).toEqual({ ...blank, stage: 'inside', cake: 2 });
    expect(readJournal(line("I have solved the guard's puzzle")).stage).toBe('later');
});

test('what to do next', () => {
    const all = { ...blank, og: 2, grew: 2, toban: 2 } as Journal;
    expect(next({ ...blank, stage: 'none' }, holding())).toBe('start');
    expect(next({ ...blank, stage: 'started' }, holding())).toBe('bush');
    expect(next({ ...blank, stage: 'started' }, holding(ITEM.nails))).toBe('nails');
    expect(next(blank, holding())).toBe('og');
    expect(next({ ...blank, og: 1 }, holding(ITEM.key))).toBe('grew');
    expect(next({ ...blank, og: 1, grew: 1 }, holding(ITEM.key))).toBe('cave');
    expect(next({ ...blank, og: 1 }, holding())).toBe('og');   // the key is lost
    expect(next({ ...blank, og: 1, toban: 1, grew: 1 }, holding(ITEM.gold))).toBe('cave');
    expect(next({ ...blank, og: 1, toban: 2, grew: 1 }, holding(ITEM.gold))).toBe('cave');   // no tooth yet
    expect(next({ ...blank, og: 1, toban: 2, grew: 1 }, holding(ITEM.gold, ITEM.tooth))).toBe('og');
    expect(next({ ...blank, og: 2, toban: 2, grew: 1 }, holding(ITEM.tooth))).toBe('grew');
    expect(next({ ...blank, og: 2, toban: 2, grew: 1 }, holding())).toBe('cave');
    expect(next(all, holding(ITEM.part1, ITEM.part2, ITEM.part3))).toBe('parts');
    expect(next(all, holding(ITEM.relic))).toBe('relic');
    expect(next(all, holding())).toBe('parts');   // the wizard replaces a lost relic
    expect(next({ ...all, stage: 'inside' }, holding())).toBe('cake');
    expect(next({ ...all, stage: 'inside', cake: 1 }, holding(ITEM.cake))).toBe('cake');
    expect(next({ ...all, stage: 'inside', cake: 2 }, holding())).toBe('done');
    expect(next({ ...all, stage: 'later' }, holding())).toBe('unknown');
});

test('the ids are the server\'s own', () => {
    const pack = (f: string) => readFileSync(`${CONTENT}/pack/${f}.pack`, 'latin1').split(/\r?\n/);
    const names = { npc: { wizard: 'watchtower_wizard', og: 'og', grew: 'grew', toban: 'toban', gorad: 'gorad', relicGuard: 'ogre_guard2', cakeGuard: 'ogre_guard3', cakeTrader: 'ogre_trader2' },
        obj: { nails: 'fingernails', key: 'toban_key', gold: 'stolen_gold', tooth: 'ogretooth', part1: 'relicpart1', part2: 'relicpart2', part3: 'relicpart3', relic: 'ogrerelic', cake: 'rockcake', bones: 'dragon_bones', rope: 'rope' },
        loc: { bush: 'watchtowerbushnail', towerLadder: 'towerladder', rocks: 'loc_2299', ladderUp: 'watchladderup', cave: 'tobancave', caveLadder: 'tobanladderdown', chest: 'tobanchest', gate: 'ogreguardgate2', stall: 'rockcounter_withcakes', wall: 'ganothbattlement', jump: 'tanothjump1', tree: 'tree_ropeswing4_norope', swing: 'tree_ropeswing3' } };
    for (const [f, ids] of [['npc', ID], ['obj', ITEM], ['loc', LOC]] as const) for (const [k, id] of Object.entries(ids)) expect(pack(f)).toContain(`${id}=${(names[f] as Record<string, string>)[k]}`);
});

test('every leg can be walked without leaving its part of the map', () => {
    const leg = (a: Pt, b: Pt, off = 0) => {
        let { x, z } = a;
        for (const q of findLongPath(0, a.x, a.z, b.x, b.z, 3000)) while (x !== q.x || z !== q.z) { x += Math.sign(q.x - x); z += Math.sign(q.z - z); if (where({ x, z }) !== where(a)) throw new Error(`${x},${z} is ${where({ x, z })}, not ${where(a)}`); }
        expect(Math.max(Math.abs(x - b.x), Math.abs(z - b.z))).toBeLessThanOrEqual(off);
    };
    const routes: [string, Pt[]][] = [
        ['out', [AT.seers, AT.rocks, AT.tower, AT.bush, AT.tower, AT.bank, AT.og, AT.cave, AT.og, AT.rope, AT.tower, AT.gateOut, AT.bank, AT.gateOut]],
        ['out', [{ x: 2546, z: 3065 }, AT.gateOut]],   // where the guard throws him
        ['out', [{ x: 2500, z: 2988 }, AT.og]], ['out', [{ x: 2511, z: 3096 }, AT.tower]], ['out', [{ x: 2523, z: 2998 }, AT.tower]], ['out', [AT.camelot, AT.seers]],
        ['toban', [AT.toban, AT.chest, AT.toban, AT.gorad, AT.ropeSpawn, AT.toban]], ['grew', [{ x: 2505, z: 3087 }, AT.grew, AT.swing]],
        ['city', [AT.gateIn, AT.stall, AT.wall]], ['ledge', [AT.ledge, AT.jump]], ['island', [AT.island, AT.spot, AT.island]],
    ];
    for (const [w, r] of routes) for (let i = 1; i < r.length; i++) { expect(where(r[i - 1]!)).toBe(w as never); leg(r[i - 1]!, r[i]!, 1); }
}, 90_000);
