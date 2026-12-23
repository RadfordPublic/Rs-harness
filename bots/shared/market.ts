// Prints every Grand Exchange item with open offers (public prices; no bot or login needed).
//   bun bots/shared/market.ts [query]
import { MarketClient } from '../../sdk/market';
const mc = new MarketClient('http://localhost:8888');
const m = { items: [] as Awaited<ReturnType<MarketClient['items']>>['items'] };
for (let offset = 0; ; offset += 100) {
    const page = await mc.items(process.argv[2] ?? '', { limit: 100, offset, sort: 'sellRecent' });
    m.items.push(...page.items);
    if (page.items.length < 100) break;
}
const open = m.items.filter(i => i.sellQuantity || i.buyQuantity);
console.log(`${open.length} items with open offers (of ${m.items.length})`);
for (const i of open.sort((a, b) => b.sellQuantity - a.sellQuantity))
    console.log(`${i.name.padEnd(28)} sell ${String(i.sellQuantity).padStart(6)} @${i.ask ?? '-'}  buy ${String(i.buyQuantity).padStart(5)} @${i.bid ?? '-'}  7d vol ${i.volume}`);
