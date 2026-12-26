import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Ranging Guild shopping for the Kalphite Queen: rune arrows, ADAMANT adamant ones for when those run out, and a coif. The arrows are banked and druids.ts leaves
// them there. The price climbs 1% of base for each one bought, so it stops at MAX_PRICE. Coins come from Seers' bank.
//   ARROWS=300 MAX_PRICE=1600 bun --env-file=bots/samrange/bot.env bots/samrange/guild_shop.ts
const ARROWS = Number(process.env.ARROWS ?? 300), ADAMANT = Number(process.env.ADAMANT ?? 0), MAX_PRICE = Number(process.env.MAX_PRICE ?? 1600), COINS = 400_000;
const BANK = { x: 2725, z: 3491 }, DOOR = { x: 2657, z: 3439 }, BOWS = { x: 2673, z: 3434 }, ARMOUR = { x: 2667, z: 3436 };
const RUNE = /^rune arrow$/i, ADDY = /^adamant arrow$/i, COIF = /^coif$/i, GP = /^coins$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!;
    const near = (t: { x: number; z: number }, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;
    async function go(t: { x: number; z: number }, label: string, d = 3) {
        for (let i = 0; i < 12 && !near(t, d); i++) await h.walk(t, label, d - 1);
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    // The guild is a diamond around (2668, 3429); its only door is on the north-west side.
    const inside = () => Math.abs(me().worldX - 2668) + Math.abs(me().worldZ - 3429) <= 18;
    async function door(goIn: boolean) {
        for (let i = 0; i < 6 && inside() !== goIn; i++) {
            await go(goIn ? DOOR : { x: 2659, z: 3437 }, 'the guild door', 2);
            const d = (await sdk.scanNearbyLocs(6)).filter(l => /door/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
            if (d) await bot.interactLoc(d, /open/i);
            await sdk.waitForTicks(4);
            await h.chat();
        }
        if (inside() !== goIn) { await h.scan('guild door'); throw new Error(`stuck: guild door at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
    }
    async function openBank() {
        await go(BANK, "Seers' bank");
        if (!(await bot.openBank()).success) throw new Error(`the bank won't open at ${h.pos()}`);
    }

    await openBank();
    for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
    await bot.withdrawItem(GP, COINS);
    await bot.closeBank();
    if (h.count(GP) < COINS) throw new Error(`only ${h.count(GP)} coins`);

    await door(true);
    if (!sdk.getEquipment().some(e => COIF.test(e.name))) {
        await go(ARMOUR, 'the armour salesman', 4);
        if (!(await bot.openShop(/^armour salesman$/i)).success) throw new Error('the armour shop would not open');
        await bot.buyFromShop(COIF, 1);
        await bot.closeShop();
        if (h.has(COIF)) await bot.equipItem(COIF);
    }

    await go(BOWS, 'the bow salesman', 4);
    if (!(await bot.openShop(/^bow and arrow salesman$/i)).success) throw new Error('the bow shop would not open');
    for (const [re, want, max] of [[RUNE, ARROWS, MAX_PRICE], [ADDY, ADAMANT, MAX_PRICE / 4]] as const) for (let i = 0; i < 60 && h.count(re) < want; i++) {
        const s = sdk.getState()!.shop.shopItems.find(s => re.test(s.name));
        if (!s?.count || s.buyPrice > max) { console.log(`stopping: ${s?.count ?? 0} left at ${s?.buyPrice ?? '?'} gp`); break; }
        if (!(await bot.buyFromShop(re, Math.min(10, want - h.count(re), s.count))).success) break;
        await sdk.waitForTicks(1);
    }
    await bot.closeShop();
    const got = h.count(RUNE), addy = h.count(ADDY), spent = COINS - h.count(GP);

    await door(false);
    await openBank();
    for (const re of [RUNE, ADDY, GP]) if (h.has(re)) await bot.depositItem(re, -1);
    await bot.closeBank();
    console.log(`done: ${got} rune and ${addy} adamant arrows banked, coif ${sdk.getEquipment().some(e => COIF.test(e.name)) ? 'worn' : 'missing'}, ${spent} coins spent`);
}, { timeout: 25 * 60_000 });
