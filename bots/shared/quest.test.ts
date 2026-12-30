import { expect, test } from 'bun:test';
import { shorten } from './lib';

test('a long stretch is cut short on the same line, a short one is left alone', () => {
    expect(shorten({ x: 3212, z: 3438 }, { x: 3212, z: 3472 }, 12)).toEqual({ x: 3212, z: 3450 });
    expect(shorten({ x: 10, z: 10 }, { x: -20, z: 40 }, 12)).toEqual({ x: -2, z: 22 });
    expect(shorten({ x: 10, z: 10 }, { x: 13, z: 9 }, 12)).toEqual({ x: 13, z: 9 });
    expect(shorten({ x: 10, z: 10 }, { x: 10, z: 10 }, 12)).toEqual({ x: 10, z: 10 });
});
