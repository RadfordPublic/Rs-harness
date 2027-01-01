import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { after, EMPTY, GRASS, HERBS, makeable, NEWT, nextHerb, POTIONS, WATER } from './brew';

const LEVEL = Number(readFileSync(`${import.meta.dir}/../../server/content/scripts/skill_herblore/configs/brewing/brew_potion.param`, 'utf8').match(/\[brew_potion_level\][^\[]*?default=(\d+)/)?.[1]);
const stock = (o: Record<number, number>) => (id: number) => o[id] ?? 0;
test('ids are the ones the game mixes', () => {
    const root = `${import.meta.dir}/../../server/content`, ids = new Map([...readFileSync(`${root}/pack/obj.pack`, 'utf8').matchAll(/^(\d+)=(\S+)/gm)].map(m => [Number(m[1]), m[2]!]));
    const brews = readFileSync(`${root}/scripts/skill_herblore/configs/brewing/brew_potion.struct`, 'utf8').split(/^\[/m).map(s => Object.fromEntries([...s.matchAll(/brew_potion_(\w+),([^\r\n]+)/g)].map(m => [m[1]!, m[2]!.trim()])));
    const brew = (a: number, b: number) => brews.find(s => s.ingredient === ids.get(a) && s.solvent === ids.get(b));
    for (const p of POTIONS) {
        expect(brew(p.herb, WATER)?.mixture).toBe(ids.get(p.unf));
        expect(brew(p.second, p.unf)?.mixture).toBe(ids.get(p.out));
        expect(Number(brew(p.second, p.unf)?.level ?? LEVEL)).toBe(p.level);
    }
    for (const [raw, clean] of Object.values(HERBS)) expect(ids.get(raw)!.replace('unidentified_', '')).toBe(ids.get(clean)!.replace(/_(leaf|weed)$/, m => m === '_weed' && clean === 267 ? m : ''));
    expect([ids.get(EMPTY), ids.get(GRASS), ids.get(NEWT)]).toEqual(['vial_empty', 'snape_grass', 'eye_of_newt']);
});
test('learns on the best herb there is until prayer potions, then only cleans what is wanted', () => {
    expect(nextHerb(3, stock({ 199: 9, 201: 9 }))![0]).toBe(199);
    expect(nextHerb(24, stock({ 199: 9, 205: 9, 207: 9 }))![0]).toBe(205);
    expect(nextHerb(25, stock({ 205: 9, 207: 9 }))![0]).toBe(207);
    expect(nextHerb(38, stock({ 199: 9, 205: 9 }))).toBeUndefined();
});
test('makes no more than the scarcest ingredient', () => {
    const [prayer] = POTIONS;
    expect(makeable(prayer!, 38, stock({ 257: 50, [WATER]: 10, 99: 3, [GRASS]: 40 }))).toBe(13);
    expect(makeable(prayer!, 37, stock({ 99: 3, [GRASS]: 40 }))).toBe(0);
});
test('goes back to the fountain while there are empty vials, and stops when a potion is used up', () => {
    const [prayer] = POTIONS;
    expect(after(prayer!, stock({ 257: 9, [EMPTY]: 9 }))).toBe('fetch');
    expect(after(prayer!, stock({ 257: 9, [EMPTY]: 9, [GRASS]: 1 }))).toBe('fill');
    expect(after(prayer!, stock({ 99: 1 }))).toBe('fetch');
    expect(after(prayer!, stock({ 257: 9, [GRASS]: 1 }))).toBeUndefined();
    expect(after(prayer!, stock({ [EMPTY]: 9, [GRASS]: 1 }))).toBeUndefined();
});
