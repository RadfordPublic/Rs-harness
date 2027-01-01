import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Prayer gear for Sam (+24 together): a holy symbol made from scratch, the monk's robes from the monastery, and the Holy Book of Saradomin for the casket from Horror from the Deep.
// Skips what he already has, so it can be stopped and run again.
//   . bots/shared/busy.sh; bun --env-file=bots/sam/bot.env bots/sam/prayer_gear.ts      ONLY=robes for just the robes, and a staff of fire from Zaff: enough for another bot's Barrows runs
const ID = { ore: 442, bar: 2355, mould: 1599, wool: 1759, unstrung: 1714, strung: 1716, symbol: 1718, top: 544, bottom: 542, casket: 3849, book: 3839, pick: 1275, coins: 995, law: 563, air: 556, earth: 557, water: 555, shark: 385 };
const BANK = { x: 3185, z: 3436 }, ROCKS = [2100, 2101], STAFF = 1387, LADDER = 2641, ABBOT = 801, JERED = 802, JOSSIK = 1334;
await runScript(async ({ bot, sdk }) => {
    const robes = process.env.ONLY === 'robes', q = questing(bot, sdk), { go, use, held, me, tele } = q, upstairs = () => me().level === 1;
    const KIT = [ID.ore, ID.bar, ID.mould, ID.wool, ID.unstrung, ID.strung, ID.symbol, ID.top, ID.bottom, ID.casket, ID.book, ID.pick, STAFF];
    await bot.closeInterface();
    await q.pack(BANK, [[ID.coins, 5000], [ID.law, 6], [ID.air, 30], [ID.earth, 2], [ID.water, 6], [554, 2], [ID.shark, 6]], KIT);

    if (robes && !held(STAFF)) { await q.buy(STAFF, 1, { x: 3203, z: 3432 }, /^zaff$/i, /^staff of fire$/i); console.log('GOT the staff'); }
    if (!robes && !held(ID.symbol)) {
        if (!held(ID.strung)) {
            if (!held(ID.wool)) throw new Error('no ball of wool');
            if (!held(ID.unstrung)) {
                if (!held(ID.bar) && !held(ID.ore)) {
                    await go({ x: 3180, z: 3371 }, 'the silver rocks', 3);
                    for (let i = 0; i < 20 && !held(ID.ore); i++) {
                        const r = (await sdk.scanNearbyLocs(14)).filter(l => ROCKS.includes(l.id)).sort((a, b) => a.distance - b.distance)[0];
                        if (r) await sdk.sendInteractLoc(r.x, r.z, r.id, 1);
                        await sdk.waitForCondition(() => held(ID.ore), 8_000).catch(() => {});
                    }
                    if (!held(ID.ore)) throw new Error(`no silver: ${q.last()}`);
                }
                await tele('lumbridge');
                await q.buy(ID.mould, 1, { x: 3321, z: 3193 }, /^dommik$/i, /^holy mould$|^holy symbol mould$/i);
                await go({ x: 3275, z: 3186 }, 'the furnace');
                if (!held(ID.bar)) await use(2781, 'a silver bar', () => held(ID.bar), [], ID.ore);
                await use(2781, 'the symbol', () => held(ID.unstrung), [/saradomin/i], ID.bar);
            }
            await q.mix(ID.wool, ID.unstrung, ID.strung);
        }
        console.log('GOT the symbol, to be blessed');
    }
    if (!robes && !held(ID.symbol) || !held(ID.top) || !held(ID.bottom)) {
        await tele('falador'); await go({ x: 3051, z: 3490 }, 'the monastery', 4);
        if (!upstairs()) {
            await go({ x: 3048, z: 3484 }, 'the ladder', 2);
            if (sdk.getNearbyNpcs().some(n => n.id === ABBOT)) await q.talk(ABBOT, 'Abbot Langley', [/further into/i, /join your order/i, /bit out the way/i]);
            await use(LADDER, 'the ladder', upstairs, [/join your order/i]);
        }
        if (!robes && !held(ID.symbol)) { await q.talk(JERED, 'Brother Jered', [/what can you do/i, /yes please/i]); await q.listen(() => held(ID.symbol)); }
        await q.pickUp(ID.top, { x: 3059, z: 3487 }, "the monk's robe top"); await q.pickUp(ID.bottom, { x: 3059, z: 3488 }, "the monk's robe bottom");
        console.log('GOT the symbol and robes');
    }
    if (!robes && !held(ID.book)) {
        if (!held(ID.casket)) throw new Error('no casket');
        await tele('camelot'); await go({ x: 2599, z: 3608 }, 'the bridge', 1);
        await use(4616, 'the broken bridge', () => me().worldX < 2597);
        const indoors = () => me().worldZ >= 3636 && me().worldZ < 3700;
        await go({ x: 2509, z: 3634 }, 'the lighthouse', 2); await use(4577, 'the lighthouse door', indoors);
        await use(4568, 'the stairs', upstairs);
        await q.talk(JOSSIK, 'Jossik', [/^saradomin/i]);
        if (!held(ID.book)) throw new Error(`Jossik gave nothing: ${q.last()}`);
        console.log('GOT the book');
    }
    await tele('varrock');
    await go(BANK, 'the bank', 3); await q.strip(); await q.dress(robes ? [ID.top, ID.bottom] : [ID.symbol, ID.top, ID.bottom, ID.book]);
    console.log(`PRAYER GEAR ON: ${sdk.getEquipment().map(e => e.name).join(', ')}`);
}, { timeout: 40 * 60_000 });
