import { Database } from 'bun:sqlite';
import type { Report } from '../../bots/samticker/market';

const ROOT = `${import.meta.dir}/../..`, DAY = 86_400_000;
export type Flow = { seller: string; buyer: string; item: string; n: number };

/** Every day from the first trade to `now`, quiet days included, so gaps show as gaps. */
export function daily(trades: { day: string; n: number }[], now: number): { day: string; n: number }[] {
    if (!trades.length) return [];
    const by = new Map(trades.map(t => [t.day, t.n])), out: { day: string; n: number }[] = [];
    for (let t = Date.parse(trades[0]!.day); t <= now; t += DAY) { const day = new Date(t).toISOString().slice(0, 10); out.push({ day, n: by.get(day) ?? 0 }); }
    return out;
}

/** Who sells what to whom, trades per day, and samticker's reports. Read-only. */
export async function economy(names: Map<number, string>) {
    const db = new Database(`${ROOT}/rs-sdk/server/engine/data/market.sqlite`, { readonly: true });
    const flows = db.query<{ seller: string; buyer: string; item: number; n: number }, []>(
        'SELECT s.owner seller, b.owner buyer, t.item, sum(t.quantity) n FROM trades t JOIN offers b ON b.id=t.buy_offer JOIN offers s ON s.id=t.sell_offer GROUP BY 1,2,3 ORDER BY n DESC').all()
        .map((f): Flow => ({ ...f, item: names.get(f.item) ?? `item ${f.item}` }));
    const days = daily(db.query<{ day: string; n: number }, []>("SELECT date(time/1000,'unixepoch') day, sum(quantity) n FROM trades GROUP BY 1 ORDER BY 1").all(), Date.now());
    const file = Bun.file(`${ROOT}/rs-sdk/bots/samticker/market_progress.json`);
    const reports: Report[] = await file.exists() ? (await file.json()).reports : [];
    return { flows, days, shelf: reports[0]?.rows.filter(r => r.stock > 0) ?? [], reports: reports.slice(0, 12).map(({ at, headlines }) => ({ at, headlines })) };
}
