import { expect, test } from 'bun:test';
import { findLongPath } from '../../sdk/pathfinding';
import type { Pt } from '../shared/lib';
import { readFileSync } from 'fs';
import { AT_KOJO, AT_MURPHY, AT_PROFESSOR, BANK, CAMELOT, CHART, describe as clueText, DIGS, GNOME_GATE, inKeep, inStronghold, LEVER_IN, LEVER_OUT, nextStep, notReady, routeFrom, SEXTANT, SPADE, SPADE_AT, TALKS, TELES, WATCH, wayBack, WEB_SOUTH } from './clue';
import { where } from './watchtower';

// bun test ./bots/sam/clue.test.ts   (from rs-sdk/). The path map takes about 20 s to load.
/** A value from the clue's own config block. */
const clueParam = (name: string, key: string) => readFileSync(`${import.meta.dir}/../../server/content/scripts/minigames/game_trail/configs/trail_hard.obj`, 'latin1').split(/^\[/m).find(b => b.startsWith(`${name}]`))!.match(new RegExp(`^param=${key},(.+?)\\r?$`, 'm'))?.[1] ?? '';
const item = (id: number, name: string) => ({ id, name });
const clue = item(3558, 'Clue scroll'), tools = [item(SPADE, 'Spade'), item(SEXTANT, 'Sextant'), item(WATCH, 'Watch'), item(CHART, 'Chart')];
const sword = item(1, 'Rune longsword'), sharks = Array.from({ length: 12 }, () => item(385, 'Shark')), pot = item(2, 'Prayer potion(3)');

test('what to do next', () => {
    expect(nextStep([])).toBe('no clue');
    expect(nextStep([clue])).toBe('tools');
    expect(nextStep([clue, ...tools.slice(1)])).toBe('tools');
    expect(nextStep([clue, ...tools])).toBe('dig');
    expect(nextStep([item(3546, 'Clue scroll'), ...tools])).toBe('dig');
    expect(nextStep([item(2788, 'Clue scroll'), ...tools.slice(0, 1)])).toBe('dig');   // a riddle: no sextant needed
    expect(nextStep([item(2788, 'Clue scroll')])).toBe('tools');
    expect(nextStep([item(3577, 'Clue scroll')])).toBe('talk');
    expect(nextStep([item(3560, 'Clue scroll'), ...tools])).toBe('unknown clue');
    expect(nextStep([item(3559, 'Casket'), ...tools])).toBe('open');
    expect(nextStep([item(405, 'Casket'), clue, ...tools])).toBe('dig');   // from a fishing net
});

test('the lever is only pulled with the right things', () => {
    const real = [clue, ...tools, ...sharks, pot], drill = [...sharks, pot];
    expect(notReady([sword], real, false)).toBeNull();
    expect(notReady([sword], drill, true)).toBeNull();
    expect(notReady([sword, item(3, 'Dragon chainbody')], real, false)).toContain('Dragon chainbody');
    expect(notReady([sword], [...real, item(4, 'Abyssal whip')], false)).toContain('Abyssal whip');
    expect(notReady([], real, false)).toContain('sword');
    expect(notReady([sword], real.filter(i => i.id !== CHART), false)).toContain('tools missing');
    expect(notReady([sword], [...tools, ...drill], false)).toContain('no clue');
    expect(notReady([sword], [clue, ...tools, ...sharks.slice(4), pot], false)).toContain('sharks');
    expect(notReady([sword], [clue, ...drill], true)).toContain('drill');
    expect(notReady([sword], [tools[1]!, ...drill], true)).toContain('drill');
});

test('the ogres\' island needs a way home, the toll and antipoison', () => {
    const law = item(563, 'Law rune'), air = { ...item(556, 'Air rune'), count: 10 }, coins = { ...item(995, 'Coins'), count: 100 }, anti = item(175, 'Antipoison(3)');
    const base = [item(3546, 'Clue scroll'), ...tools, ...sharks, pot], all = [...base, law, air, coins, anti];
    expect(notReady([sword], all, false)).toBeNull();
    expect(notReady([sword], [...base, air, coins, anti], false)).toContain('teleport');
    expect(notReady([sword], [...base, law, { ...air, count: 4 }, coins, anti], false)).toContain('teleport');
    expect(notReady([sword], [...base, law, air, { ...coins, count: 19 }, anti], false)).toContain('coins');
    expect(notReady([sword], [...base, law, air, coins], false)).toContain('antipoison');
    const draynor = [item(2780, 'Clue scroll'), tools[0]!, ...sharks, pot, law, air];
    expect(notReady([sword], [...draynor, item(557, 'Earth rune')], false)).toBeNull();
    expect(notReady([sword], draynor, false)).toContain('lumbridge');
});

test('the spots and caskets are the server\'s own', () => {
    for (const [id, d] of Object.entries(DIGS)) {
        const [name, , coord] = clueText(+id).split(' | '), [level, mx, mz, lx, lz] = coord!.split('_').map(Number) as [number, number, number, number, number];
        expect([level, mx * 64 + lx, mz * 64 + lz]).toEqual([0, d.x, d.z]);
        expect(clueText(d.casket)).toStartWith(`${name}_casket`);
        if (d.route) expect(d.route.at(-1)).toEqual({ x: d.x, z: d.z }); else expect(where(d)).toBe(d.tele ? 'out' : 'island');
        const guard = readFileSync(`${import.meta.dir}/../../server/content/pack/npc.pack`, 'latin1').match(new RegExp(`^${d.guardian}=(.+?)\\r?$`, 'm'))?.[1] ?? '';
        expect(clueParam(name!, 'trail_guardian')).toBe(guard);
        expect(d.shield).toBe(guard === 'trail_hard' ? 'protect_from_magic' : 'protect_from_melee');
        expect(d.tools.includes(SEXTANT)).toBe(clueParam(name!, 'trail_sextant') === 'yes');
    }
});

test('the people and puzzle boxes are the server\'s own', () => {
    const pack = (f: string) => readFileSync(`${import.meta.dir}/../../server/content/pack/${f}.pack`, 'latin1').split(/\r?\n/);
    for (const [id, t] of Object.entries(TALKS)) if (t.box) expect(pack('obj')).toContain(`${t.box}=${clueText(+id).split(' | ')[0]}_puzzlebox`);
    expect(pack('npc')).toContain(`${TALKS[3577]!.npc}=gnometrainer`);
});

test('only the keep is on the lever\'s side of the web', () => {
    expect([LEVER_OUT, WEB_SOUTH].map(inKeep)).toEqual([true, true]);
    for (const { route } of Object.values(DIGS)) expect(!!route?.some(inKeep)).toBe(false);   // most of it lies further south than the web
});

test('the way back starts at the nearest point and never skips one', () => {
    const r = DIGS[3558]!.route!;
    expect(wayBack(r.at(-1)!, r)).toEqual([...r].reverse());
    expect(wayBack({ x: 3215, z: 3943 }, r)).toEqual([r[2]!, r[1]!, r[0]!]);
    expect(wayBack({ x: 3158, z: 3953 }, r)).toEqual([r[0]!]);
    expect(routeFrom({ x: 3172, z: 3886 })).toBe(DIGS[2788]!.route!);
    expect(routeFrom({ x: 3280, z: 3940 })).toBe(r);
});

test('every leg can be walked, both ways, clear of the hellhounds', () => {
    const DOGS: Pt[] = [[3175, 3906], [3178, 3929], [3186, 3913], [3193, 3926], [3195, 3915]].map(([x, z]) => ({ x: x!, z: z! }));
    const leg = (a: Pt, b: Pt) => {
        const p = findLongPath(0, a.x, a.z, b.x, b.z, 3000);
        let { x, z } = a, dog = Infinity;
        const keep = inKeep(a);
        for (const q of p) while (x !== q.x || z !== q.z) { x += Math.sign(q.x - x); z += Math.sign(q.z - z); if (inKeep({ x, z }) !== keep) throw new Error(`${x},${z} looks like the wrong side of the web`); dog = Math.min(dog, ...DOGS.map(d => Math.max(Math.abs(d.x - x), Math.abs(d.z - z)))); }
        expect(Math.max(Math.abs(x - b.x), Math.abs(z - b.z))).toBeLessThanOrEqual(1);
        return dog;
    };
    leg(LEVER_OUT, WEB_SOUTH); leg(WEB_SOUTH, LEVER_OUT);
    for (const { route = [] } of Object.values(DIGS)) for (const r of [route, [...route].reverse()]) for (let i = 1; i < r.length; i++) expect(leg(r[i - 1]!, r[i]!)).toBeGreaterThan(12);
    for (const d of Object.values(DIGS)) if (d.tele) leg(TELES[d.tele], d);
    const town = [CAMELOT, SPADE_AT, AT_PROFESSOR, AT_MURPHY, AT_KOJO, AT_PROFESSOR, BANK, LEVER_IN, BANK];
    for (let i = 1; i < town.length; i++) leg(town[i - 1]!, town[i]!);
    expect([GNOME_GATE.south, GNOME_GATE.north, TALKS[3577]!.at, BANK].map(inStronghold)).toEqual([false, true, true, false]);
    leg(BANK, GNOME_GATE.south); leg(GNOME_GATE.south, BANK); leg(CAMELOT, GNOME_GATE.south);
    leg(GNOME_GATE.north, TALKS[3577]!.at); leg(TALKS[3577]!.at, GNOME_GATE.north);
}, 90_000);
