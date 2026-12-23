import { expect, test } from 'bun:test';
import { clean } from './social';

// bun test ./tools/social.test.ts
const awake = ['samfish', 'sam'];
test('a seller may only reprice its own goods, within limits', () => {
    const price = (bot: string, item: string, gp: unknown) => clean([{ bot, price: { item, gp } }], awake);
    expect(price('samfish', 'Shark', 4)).toEqual([{ bot: 'samfish', price: { item: 'shark', gp: 4 } }]);
    for (const [bot, item, gp] of [['samfish', 'shark', 51], ['samfish', 'shark', 0], ['samfish', 'shark', 1.5], ['sam', 'shark', 4], ['samfish', 'coins', 4]] as const) expect(price(bot, item, gp)).toEqual([]);
});
test('speaks only for bots that are on, one clipped plain line', () => {
    expect(clean([{ bot: 'stranger', say: 'hi' }, { bot: 'sam', say: `a\n${'b'.repeat(300)}`, to: 'nobody' }], awake)).toEqual([{ bot: 'sam', say: `a${'b'.repeat(139)}` }]);
    expect(clean('nonsense', awake)).toEqual([]);
});
