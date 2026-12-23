/** One look at the exchange, per item that is for sale or has traded. */
export type Row = { name: string; stock: number; ask: number | null; last: number | null; sold7d: number; shop: number };
export type Report = { at: string; rows: Row[]; headlines: string[] };
const num = (n: number) => n.toLocaleString('en-US');

/** What changed since the last report, biggest news first. Only facts: every line comes from the two looks. */
export function headlines(prev: Row[] | null, now: Row[]): string[] {
    const news: [number, string][] = [];
    for (const r of now) {
        const p = prev?.find(x => x.name === r.name);
        if (!prev) continue;
        // Stock also drops when a seller cancels, so "sold" needs a trade behind it.
        const before = p?.stock ?? 0, price = num(r.ask ?? r.last ?? 0), sold = r.sold7d > (p?.sold7d ?? 0);
        if (before === 0 && r.stock > 0) news.push([90, `${r.name} is on sale: ${num(r.stock)} at ${price} gp each.`]);
        else if (before > 0 && r.stock === 0) news.push([100, sold ? `${r.name} has sold out!` : `${r.name} was pulled from sale. Nobody was buying.`]);
        else if (r.stock < before) news.push([60, `${num(before - r.stock)} ${r.name} gone from the shelf. ${num(r.stock)} left.`]);
        else if (r.stock > before) news.push([50, `${num(r.stock - before)} more ${r.name} listed. ${num(r.stock)} for sale.`]);
        if (p?.last && r.last && p.last !== r.last) news.push([80, `${r.name} ${r.last > p.last ? 'up' : 'down'} from ${num(p.last)} to ${num(r.last)} gp.`]);
    }
    for (const p of prev ?? []) if (p.stock > 0 && !now.some(r => r.name === p.name)) news.push([100, `${p.name} was pulled from sale. Nobody was buying.`]);
    return news.sort((a, b) => b[0] - a[0]).map(n => n[1]);
}

/** Something to say when nothing moved: the best bargain, else the emptiness itself. */
export function filler(now: Row[], n: number): string {
    const deals = now.filter(r => r.stock > 0 && r.ask).sort((a, b) => b.shop / b.ask! - a.shop / a.ask!);
    const r = deals[n % Math.max(1, deals.length)];
    if (!r) return 'Nothing is for sale. I am reporting live from an empty shelf.';
    return `No movement. ${r.name} still ${num(r.ask!)} gp, against a guide price of ${num(r.shop)}. ${num(r.stock)} for sale.`;
}
