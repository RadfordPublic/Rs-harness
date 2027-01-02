import { findLongPath } from '../../sdk/pathfinding';
import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { answer, broken, BROTHERS, doorAt, DRINK, ENOUGH, nextDoor, PASSAGES, potions, roomAt, versions } from './barrows';

const root = `${import.meta.dir}/../../server/content`;
const pack = (kind: string) => new Map([...readFileSync(`${root}/pack/${kind}.pack`, 'utf8').matchAll(/^(\d+)=(\S+)/gm)].map(m => [Number(m[1]), m[2]!]));
const locs = pack('loc'), npcs = pack('npc');
const map = [...readFileSync(`${root}/maps/m55_151.jm2`, 'utf8').matchAll(/^(\d) (\d+) (\d+): (\d+) \d+/gm)].map(m => ({ level: +m[1]!, x: 3520 + +m[2]!, z: 9664 + +m[3]!, name: locs.get(+m[4]!) ?? '' }));

test('every brother has his own ids, hill and prayer', () => {
    const crypts = readFileSync(`${root}/scripts/minigames/game_barrows/scripts/barrows_crypts.rs2`, 'utf8');
    for (const [name, b] of Object.entries(BROTHERS)) {
        expect([npcs.get(b.npc), locs.get(b.tomb), locs.get(b.stairs)]).toEqual([`barrows_${name}`, `barrow_${name}_sarcophagus`, `barrows_stairs_${name}`]);
        const zone = crypts.match(new RegExp(`inzone\\(0_55_51_(\\d+)_(\\d+), 0_55_51_(\\d+)_(\\d+).*// ${name}`, 'i'))!.slice(1).map(Number), x = b.hill.x - 3520, z = b.hill.z - 3264;
        // a step off the middle must still be on the hill
        expect(x - 1 >= zone[0]! && x + 1 <= zone[2]! && z - 1 >= zone[1]! && z + 1 <= zone[3]!).toBe(true);
    }
});
test('the doors are where the map has them', () => {
    for (const [letter, a, sa, b, sb] of PASSAGES) for (const [room, side] of [[a, sa], [b, sb]] as const)
        for (const p of doorAt(room, side)) expect(map.some(l => l.level === 0 && l.x === p.x && l.z === p.z && l.name.startsWith(`barrows_door_${letter}_`))).toBe(true);
    expect(map.filter(l => /^barrows_door_[a-p]_/.test(l.name)).length).toBe(PASSAGES.length * 4);
    const chest = map.find(l => l.name === 'barrows_stone_chest_closed')!; expect(roomAt(chest)).toBe('1,1');
    expect(roomAt({ x: 3520 + 14, z: 9664 + 39 })).toBeUndefined();
});
test('finds the way round whatever is locked', () => {
    const ways = [['a', 'b', 'c', 'd', '0,2'], ['a', 'f', 'g', 'h', '2,2'], ['b', 'k', 'n', 'p', '0,0'], ['h', 'm', 'o', 'p', '2,0']];
    for (const way of ways) for (const open of way.slice(0, 4)) for (const middle of ['e', 'i', 'j', 'l']) {
        const locked = new Set([...way.slice(0, 4), 'e', 'i', 'j', 'l'].filter(l => l !== open && l !== middle));
        let at = way[4]!, steps = 0;
        while (at !== '1,1' && steps++ < 9) at = nextDoor(at, locked)!.to;
        expect(at).toBe('1,1');
    }
});
test('picks the right answer of each of the four puzzles', () => {
    const first = Number(readFileSync(`${root}/scripts/minigames/game_barrows/scripts/barrows_puzzle.rs2`, 'utf8').match(/\$model = add\((\d+), multiply\(random\(4\), 6\)\)/)![1]);
    for (let n = 0; n < 4; n++) { const m = first + n * 6; expect(answer([m + 2, m, m + 1])).toBe(m); }
    expect(answer([6720, 6719, 6721])).toBe(6719);   // as Sam saw it
    expect(answer([6720, 6721])).toBeUndefined();
});
test('stops hunting where the chest stops counting', () => {
    const levels = [...readFileSync(`${root}/scripts/minigames/game_barrows/configs/barrows.npc`, 'utf8').matchAll(/category=barrows_brother[\s\S]*?param=barrows_level,(\d+)/g)].map(m => Number(m[1]));
    const most = Number(readFileSync(`${root}/scripts/minigames/game_barrows/scripts/barrows.rs2`, 'utf8').match(/%barrows_killed_monster = min\((\d+)/)![1]);
    expect(levels.length).toBe(6); expect(ENOUGH).toBe(most - levels.reduce((a, l) => a + l, 0));
});
test('drinks before one drain could take the last point, and uses up part-full potions', () => {
    const drain = Number(readFileSync(`${root}/scripts/minigames/game_barrows/configs/barrows.constant`, 'utf8').match(/\^barrows_drain = (\d+)/)![1]);
    expect(DRINK).toBeGreaterThan(drain + 5);
    expect(potions(8, 63, 34)).toEqual([[139, 2], [141, 6], [143, 1]]);
    expect(potions(6, 1, 0)).toEqual([[139, 5], [141, 1]]);
    expect(potions(8, 0, 0)).toEqual([[139, 8]]);
});
test('every passage can be walked from door to door', () => {
    for (const [letter, a, sa, b, sb] of PASSAGES) for (const [from, to] of [[doorAt(a, sa)[0], doorAt(b, sb)[0]], [doorAt(b, sb)[0], doorAt(a, sa)[0]]] as const) {
        const end = findLongPath(0, from.x, from.z, to.x, to.z, 500).at(-1);
        expect([letter, !!end && Math.max(Math.abs(end.x - to.x), Math.abs(end.z - to.z)) <= 1]).toEqual([letter, true]);
    }
}, 90_000);   // loading the map takes a while

test('worn Barrows armour is still the same piece, until it is broken', () => {
    expect(versions(4990)).toEqual([4757, 4988, 4989, 4990, 4991]);
    expect(versions(4992)).toEqual([4992]);
    expect(versions(4151)).toEqual([4151]);
    const objs = pack('obj'); for (const id of [4753, 4757, 4990, 4759]) expect(objs.get(broken(id)!)).toBe(`${objs.get(versions(id)[1]!)!.replace('_100', '')}_broken`);
    expect(broken(4151)).toBeUndefined();
});
