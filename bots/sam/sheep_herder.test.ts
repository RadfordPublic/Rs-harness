import { expect, test } from 'bun:test';
import { DIRS, readJournal, route } from './sheep_herder';

test('the sheep is pushed straight where it can be, and round a wall', () => {
    const at = (x: number, z: number) => (p: { x: number; z: number }) => p.x === x && p.z === z;
    expect(route({ x: 0, z: 0 }, 1, at(3, 0), () => true)).toEqual([1, 1, 1]);
    const wall = (p: { x: number; z: number }, dir: number) => !(p.x + DIRS[dir]!.x === 2 && Math.abs(p.z + DIRS[dir]!.z) < 2) && p.x !== 2 || Math.abs(p.z) >= 2;
    const way = route({ x: 0, z: 0 }, 1, at(5, 0), wall)!;
    const end = way.reduce((p, d) => { expect(p.x === 2 && Math.abs(p.z) < 2).toBe(false); return { x: p.x + DIRS[d]!.x, z: p.z + DIRS[d]!.z }; }, { x: 0, z: 0 });
    expect(end).toEqual({ x: 5, z: 0 });
    expect(route({ x: 0, z: 0 }, 1, at(1, 0), () => false)).toBeUndefined();
});
test('the journal says which sheep is next', () => {
    const intro = 'I bought some protective clothing from Dr Orbon in the chapel north of Ardougne Zoo. I could now kill the sheep. ';
    expect(readJournal('I can start this quest by speaking to Councillor Halgrive')).toBe('start');
    expect(readJournal('I need to get some protective clothing from Dr Orbon who is in the church')).toBe('clothes');
    expect(readJournal(`${intro}I must find the first sheep and herd it to the pen. I must find the second sheep and herd it to the pen.`)).toBe('first');
    expect(readJournal(`${intro}I have killed the first sheep and incinerated its bones. I have herded the second sheep to the pen. Now I must kill it safely.`)).toBe('second');
    expect(readJournal(`${intro}I have killed the first sheep and incinerated its bones. I have killed the second sheep and incinerated its bones. I have killed the third sheep. Now I must incinerate its bones.`)).toBe('third');
    expect(readJournal(`${intro}I should return to Councillor Halgrive to collect the reward`)).toBe('finish');
    expect(readJournal(`${intro}QUEST COMPLETE!`)).toBe('done');
});
