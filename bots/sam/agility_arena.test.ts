import { expect, test } from 'bun:test';
import { platform, route, spot } from './agility_arena';

test('routes over the arena go round the broken planks', () => {
    expect(platform(2805, 9590)).toEqual([4, 4]); expect(platform(2763, 9555)).toEqual([0, 1]); expect(spot([2, 3])).toEqual({ x: 2783, z: 9579 });
    expect(route([2, 2], [2, 2])).toEqual([]);
    expect(route([4, 4], [3, 4])).toEqual([[4, 3], [3, 3], [3, 4]]);
    expect(route([0, 1], [1, 1])).toHaveLength(3);
    for (let a = 0; a < 25; a++) for (let b = 0; b < 25; b++) { const w = route([a / 5 | 0, a % 5], [b / 5 | 0, b % 5]); expect(w.length === 0).toBe(a === b); expect(w.length).toBeLessThanOrEqual(8); }
});
