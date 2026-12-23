import { runScript } from '../../sdk/runner';
import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import { loadProgress } from './progress';

// Fleet supply sharing through the Grand Exchange (Varrock west bank), replacing trade handovers.
// Suppliers list surplus at 1gp; consumers bid a little higher and still pay the resting 1gp
// (the exchange fills at the resting offer's price and refunds the difference).
//
//   sell: bun --env-file=bots/samfish/bot.env bots/shared/ge.ts MODE=sell ITEMS="^shark$:all" KEEP=0
//   buy:  bun --env-file=bots/sam/bot.env bots/shared/ge.ts MODE=buy ITEMS="^shark$:200,^prayer potion\(4\)$:20"
//   list: ... MODE=status
// ITEMS: comma-separated "regex:amount" (case-insensitive item name; amount a number or "all").
// sell: withdraws as notes from the bank there, merges with any open offer of the same item, lists at PRICE (own choice, else 1).
// buy: buys only what is on sale right now (bid PRICE, default 50), collects, banks. Unfilled bids are cancelled.
//
// Library use from another script (bot already near Varrock, inventory with room for notes + coins):
//   import { geBuy } from '../shared/ge';   // banks the inventory first when it's too full to collect
//   await geBuy(bot, sdk, [{ re: /^shark$/i, amount: 200 }]);   // returns { name: bought }

export type Want = { re: RegExp; amount: number | 'all' };
const VARROCK_WEST_BANK = { x: 3185, z: 3436 };
const COINS = /^coins$/i;

export function parseItems(spec: string): Want[] {
    return spec.split(',').map(s => s.trim()).filter(Boolean).map(s => {
        const i = s.lastIndexOf(':');
        const amount = s.slice(i + 1).trim();
        return { re: new RegExp(s.slice(0, i).trim(), 'i'), amount: amount === 'all' ? 'all' : Number(amount) };
    });
}

async function bankHere(bot: BotActions, sdk: BotSDK) {
    await bot.closeInterface();
    for (let i = 0; i < 3; i++) {
        const p = sdk.getState()!.player;
        if (Math.hypot(p.worldX - VARROCK_WEST_BANK.x, p.worldZ - VARROCK_WEST_BANK.z) <= 6) break;
        await bot.walkTo(VARROCK_WEST_BANK.x, VARROCK_WEST_BANK.z, 2);
    }
    const r = await bot.openBank();
    if (!r.success) throw new Error(`bank won't open: ${r.message}`);
}

async function openGE(bot: BotActions) {
    const r = await bot.openGE();
    if (!r.success) throw new Error(`GE won't open: ${r.reason} ${r.message}`);
}

// Frees finished slots: collect everything claimable as notes + coins.
async function collect(bot: BotActions, sdk: BotSDK) {
    const st = sdk.getGEState();
    if (st?.offers.some(o => o.items > 0 || o.coins > 0)) await bot.collectGE();
}

/** Lists banked surplus at `price` each, or at what the bot itself chose (tools/social.ts), else 1gp. Returns { name: listed }. */
export async function geSell(bot: BotActions, sdk: BotSDK, wants: Want[], keep = 0, price?: number) {
    const chosen: Record<string, number> = loadProgress(`${import.meta.dir}/../${process.env.BOT_USERNAME}/prices_progress.json`, {});
    await bankHere(bot, sdk);
    for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
    const ids = new Map<number, string>();   // canonical (unnoted) id -> name
    for (const w of wants) {
        for (const b of sdk.getBankItems().filter(b => w.re.test(b.name))) {
            const n = (w.amount === 'all' ? b.count : Math.min(w.amount, b.count)) - keep;
            if (n <= 0) continue;
            const r = await bot.withdrawItem(b, n, { asNote: true });
            if (!r.success) { console.log(`withdraw ${b.name}: ${r.message}`); continue; }
            ids.set(b.id, b.name);
        }
    }
    await bot.closeBank();
    if (!ids.size) { console.log('sell: nothing to list'); return {}; }
    await openGE(bot);
    await collect(bot, sdk);
    // Fold an existing open listing of the same item into the new one.
    for (const o of sdk.getGEState()!.offers.filter(o => o.side === 'sell' && o.state === 'open' && ids.has(o.item))) {
        await bot.cancelGEOffer(o.id);
        await bot.collectGEOffer(o.id);
    }
    const listed: Record<string, number> = {};
    for (const [id, name] of ids) {
        const qty = sdk.getInventory().filter(i => i.name === name).reduce((n, i) => n + i.count, 0);
        if (!qty) continue;
        const each = price ?? chosen[name.toLowerCase()] ?? 1;
        const r = await bot.placeGEOffer({ item: id, side: 'sell', quantity: qty, price: each });
        console.log(`sell ${name} x${qty} @${each}: ${r.success ? 'listed' : `${r.reason} ${r.message}`}`);
        if (r.success) listed[name] = qty;
        else if (r.reason === 'no_slot') break;
    }
    await bot.closeInterface();
    // Anything unlisted (and sale coins) goes back to the bank.
    await bankHere(bot, sdk);
    for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
    await bot.closeBank();
    return listed;
}

/** Buys what is currently listed (up to each amount), bidding `price` each. Returns { name: bought }. Caller banks the notes. */
export async function geBuy(bot: BotActions, sdk: BotSDK, wants: Want[], price = 50) {
    const plan: { id: number; name: string; qty: number }[] = [];
    for (const w of wants) {
        const rows = (await sdk.getMarketItems(w.re.source.replace(/[\^$\\()]/g, '').replace(/\d+/g, '').trim(), { limit: 50 })).items;
        for (const q of rows.filter(q => w.re.test(q.name) && q.sellQuantity > 0 && q.ask !== null && q.ask <= price)) {
            const qty = w.amount === 'all' ? q.sellQuantity : Math.min(w.amount, q.sellQuantity);
            if (qty > 0) plan.push({ id: q.id, name: q.name, qty });
        }
    }
    if (!plan.length) { console.log('buy: nothing on sale'); return {}; }
    const coinsHeld = () => sdk.getInventory().filter(i => COINS.test(i.name)).reduce((n, i) => n + i.count, 0);
    const need = plan.reduce((n, p) => n + p.qty * price, 0);
    // Claims need inventory room (up to 12 offers, noted). With a full pack they stay on the exchange and hold their
    // slot: the KBD loop lost one slot a round that way until 401 buys failed on no_slot.
    const cramped = 28 - sdk.getInventory().length < 13;
    if (cramped || coinsHeld() < need) {
        await bankHere(bot, sdk);
        if (cramped) for (const it of sdk.getInventory().filter(i => !COINS.test(i.name))) await bot.depositItem(it, -1);
        const c = sdk.getBankItems().find(b => COINS.test(b.name));
        if (c && coinsHeld() < need) await bot.withdrawItem(c, Math.min(c.count, need - coinsHeld()));
        await bot.closeBank();
    }
    await openGE(bot);
    await collect(bot, sdk);
    const bought: Record<string, number> = {};
    for (const p of plan) {
        const qty = Math.min(p.qty, Math.floor(coinsHeld() / price));
        if (!qty) break;
        const r = await bot.placeGEOffer({ item: p.id, side: 'buy', quantity: qty, price });
        if (!r.success) { console.log(`buy ${p.name}: ${r.reason} ${r.message}`); if (r.reason === 'no_slot') break; continue; }
        const id = r.offer!.id;
        await sdk.waitForCondition(() => sdk.getGEState()?.offers.find(o => o.id === id)?.state !== 'open', 5_000).catch(() => {});
        const o = sdk.getGEState()!.offers.find(o => o.id === id);
        if (o?.state === 'open') await bot.cancelGEOffer(id);
        await bot.collectGEOffer(id);
        bought[p.name] = o?.filled ?? 0;
        console.log(`buy ${p.name}: ${bought[p.name]}/${qty}`);
    }
    await bot.closeInterface();
    return bought;
}

if (import.meta.main) {
    const arg = (k: string) => process.argv.slice(2).find(a => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? process.env[k];
    const MODE = arg('MODE') ?? 'status';
    const wants = parseItems(arg('ITEMS') ?? '');
    await runScript(async ({ bot, sdk }) => {
        if (MODE === 'sell') console.log(await geSell(bot, sdk, wants, Number(arg('KEEP') ?? 0), arg('PRICE') ? Number(arg('PRICE')) : undefined));
        else if (MODE === 'buy') {
            console.log(await geBuy(bot, sdk, wants, Number(arg('PRICE') ?? 50)));
            await bankHere(bot, sdk);
            for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
            await bot.closeBank();
        } else {
            await openGE(bot);
            for (const o of sdk.getGEState()!.offers) console.log(`#${o.id} slot ${o.slot} ${o.side} ${o.name} ${o.filled}/${o.quantity} @${o.price} ${o.state}`);
            await bot.closeInterface();
        }
    }, { timeout: 30 * 60_000 });
}
