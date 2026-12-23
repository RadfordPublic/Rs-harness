import { expect, test } from 'bun:test';
import { filler, headlines, type Row } from './market';

// bun test ./bots/samticker
const row = (o: Partial<Row>): Row => ({ name: 'Shark', stock: 100, ask: 1, last: 1, sold7d: 0, shop: 300, ...o });
test('sales, restocks, sell-outs and price moves', () => {
    expect(headlines([row({})], [row({ stock: 60 })])).toEqual(['40 Shark gone from the shelf. 60 left.']);
    expect(headlines([row({})], [row({ stock: 150, last: 2 })])).toEqual(['Shark up from 1 to 2 gp.', '50 more Shark listed. 150 for sale.']);
    expect(headlines([row({})], [row({ stock: 0, sold7d: 100 })])).toEqual(['Shark has sold out!']);
    expect(headlines([row({})], [row({ stock: 0 })])).toEqual(['Shark was pulled from sale. Nobody was buying.']);
    expect(headlines([row({ name: 'Pot' })], [])).toEqual(['Pot was pulled from sale. Nobody was buying.']);
    expect(headlines([row({ stock: 0 })], [row({ ask: 2_000_000 })])).toEqual(['Shark is on sale: 100 at 2,000,000 gp each.']);
});
test('no news on the first look or when nothing moved', () => { expect(headlines(null, [row({})])).toEqual([]); expect(headlines([row({})], [row({})])).toEqual([]); });
test('filler', () => { expect(filler([row({})], 3)).toContain('guide price of 300'); expect(filler([], 0)).toContain('empty shelf'); });
