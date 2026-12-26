import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// samrange (Ranged 99, Defence 1): chaos druids in Taverley Dungeon for herbs. The herbs go to test1 on the GE
// for prayer potions. Bows are two-handed (no anti-dragon shield), so dragons are out.
// Druids (2929-2937, 9846-9852) aren't aggressive; the black knights near them are, but hit low.
// Arrows are picked back up after every kill. Banks at Falador west.
//   STEP=shop    walk to Lowe's (Varrock), buy steel arrows with the coins, bank at Falador
//                (bank() also does this by itself when arrows < RESTOCK and the bank has coins)
//   STEP=loop    druid trips (default)    MINUTES=120 FOOD=6
const STEP = process.env.STEP ?? 'loop';
const MINUTES = Number(process.env.MINUTES ?? 120);
const FOOD_N = Number(process.env.FOOD ?? 6);

const BANK = { x: 2946, z: 3368 };
const LADDER = { x: 2884, z: 3397 };
const DRUIDS = { x: 2933, z: 9849 };
const LOWE = { x: 3232, z: 3423 };
const ARROWS = /^(bronze|iron|steel|mithril|adamant|rune) arrow$/i;
const GOOD_ARROWS = /^(steel|mithril|adamant|rune) arrow$/i;
const BOW = /^(magic|oak) shortbow$/i;
const MAGIC_BOW = /^magic shortbow$/i;   // fires up to rune arrows; the oak only up to steel
const FOOD = /^(shrimps|anchovies|trout|salmon|lobster|tuna|swordfish|shark)$/i;
const LOOT = /^(herb|.* leaf|.*weed|kwuarm|cadantine|lantadyme|avantoe|dwarf weed|torstol|snapdragon|toadflax|harralander|tarromin|marrentill|law rune|nature rune|uncut .*)$/i;
const KEEP = /^((magic|oak) shortbow|dragon vambraces|dragonhide (chaps|body)|(bronze|iron|steel|mithril|adamant|rune) arrow)$/i;   // coins stay in the bank (lost on death)
const RESTOCK = Number(process.env.RESTOCK ?? 250);   // bank() runs the Lowe's step below this many steel-or-better arrows
const SHOP_MIN_GP = 2000;
const MAX_ARROW_PRICE = Number(process.env.MAX_ARROW_PRICE ?? 150);   // Lowe's price climbs steeply as its stock drops (1011 arrows cost 57k)
// Longrange: Ranged is 99, so the XP goes to Defence (tank build). STYLE=rapid for kill speed.
const STYLE = new RegExp(process.env.STYLE ?? 'long', 'i');
const ARROW_TIERS = ['rune', 'adamant', 'mithril', 'steel', 'iron', 'bronze'];
const SHOP_ARROWS = ['rune arrow', 'adamant arrow', 'mithril arrow', 'steel arrow', 'iron arrow', 'bronze arrow'];   // best first

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const deadline = Date.now() + MINUTES * 60_000;
    const me = () => sdk.getState()!.player;
    const hp = () => sdk.getSkill('Hitpoints')!.level, maxHp = () => sdk.getSkill('Hitpoints')!.baseLevel;
    const worn = (re: RegExp) => sdk.getEquipment().filter(e => re.test(e.name)).reduce((n, e) => n + (e.count ?? 1), 0);
    const arrows = () => h.count(ARROWS) + worn(ARROWS);
    const goodArrows = () => h.count(GOOD_ARROWS) + worn(GOOD_ARROWS);
    const underground = () => me().worldZ > 9000;
    let kills = 0, herbs = 0, shopTried = false;
    const badPiles = new Set<string>();   // ground piles we failed to reach (behind a wall): don't loop on them

    async function gear() {
        if (h.has(MAGIC_BOW)) await bot.equipItem(MAGIC_BOW);
        else if (h.has(BOW) && !worn(BOW)) await bot.equipItem(BOW);
        for (const re of [/^dragon vambraces$/i, /^dragonhide chaps$/i]) if (h.has(re)) await bot.equipItem(re);
        if (h.has(/^dragonhide body$/i) && sdk.getSkill('Defence')!.baseLevel >= 40) await bot.equipItem(/^dragonhide body$/i);
        // wear the best arrows the bow fires (the magic shortbow fires up to rune, the oak up to steel)
        const tier = (n: string) => ARROW_TIERS.findIndex(t => n.toLowerCase().startsWith(t));
        const fires = (n: string) => worn(MAGIC_BOW) > 0 || tier(n) >= ARROW_TIERS.indexOf('steel');
        const a = sdk.getInventory().filter(i => ARROWS.test(i.name) && fires(i.name)).sort((x, y) => tier(x.name) - tier(y.name))[0];
        const w = sdk.getEquipment().find(e => ARROWS.test(e.name));
        if (a && (!w || tier(a.name) < tier(w.name) || !fires(w.name))) await bot.equipItem(a);
        const cs = sdk.getState()?.combatStyle;
        const style = cs?.styles.find(s => STYLE.test(s.name));
        if (style && cs?.currentStyle !== style.index) await sdk.sendSetCombatStyle(style.index);
    }

    async function bank() {
        if (underground()) {
            for (let i = 0; i < 4 && !(await h.walk({ x: LADDER.x, z: LADDER.z + 6400 }, 'ladder up', 2)); i++);
            await h.climb('up', /ladder/i);
        }
        for (let i = 0; i < 6 && !(await h.walk(BANK, 'falador bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))])
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        if (!worn(BOW) && !h.has(BOW)) await bot.withdrawItem(BOW, 1).catch(() => {});
        if (worn(MAGIC_BOW) && h.has(/^oak shortbow$/i)) await bot.depositItem(/^oak shortbow$/i, -1);
        const best = (n: string) => ARROW_TIERS.findIndex(t => n.toLowerCase().startsWith(t));
        for (const a of sdk.getBankItems().filter(i => ARROWS.test(i.name)).sort((x, y) => best(x.name) - best(y.name))) if (arrows() < 300 && !/^rune/i.test(a.name)) await bot.withdrawItem(a, a.count);   // rune arrows are for the Kalphite Queen
        const f = sdk.getBankItems().find(i => /^shark$/i.test(i.name)) ?? sdk.getBankItems().find(i => FOOD.test(i.name));
        if (f) await bot.withdrawItem(f, Math.min(FOOD_N, f.count));
        const banked = sdk.getBankItems().filter(i => /^herb$/i.test(i.name)).reduce((n, i) => n + i.count, 0);
        const gp = sdk.getBankItems().find(i => /^coins$/i.test(i.name));
        if (goodArrows() < RESTOCK && !shopTried && gp && gp.count >= SHOP_MIN_GP) {
            shopTried = true;   // once per run: Lowe's stock is limited and refills slowly
            await bot.withdrawItem(gp, Math.min(gp.count, 100_000));   // coins are lost on death
            await bot.closeBank();
            console.log(`good arrows ${goodArrows()} < ${RESTOCK}: shopping with ${h.count(/^coins$/i)} gp`);
            await shop();
            return;
        }
        await bot.closeBank();
        await gear();
        console.log(`banked | herbs in bank ${banked} | arrows ${arrows()} food ${h.count(FOOD)} | ${kills} kills`);
    }

    async function shop() {
        for (let i = 0; i < 6 && !(await h.walk(LOWE, 'lowe')); i++);
        if (!(await bot.openShop(/lowe/i)).success) throw new Error('lowe shop would not open');
        const coins = h.count(/^coins$/i);
        if (!worn(BOW) && !h.has(BOW)) console.log('bow:', (await bot.buyFromShop(BOW, 1)).message);
        const before = arrows();
        const magic = worn(MAGIC_BOW) > 0;
        for (const name of SHOP_ARROWS.filter(n => magic || /^(steel|iron|bronze)/.test(n))) {   // the price climbs as the stock drops: small lots, stop above MAX_ARROW_PRICE
            const re = new RegExp(`^${name}$`, 'i');
            if (!GOOD_ARROWS.test(name) && arrows() >= RESTOCK) break;   // bronze and iron only when nearly out
            for (let i = 0; i < 40; i++) {
                const st = sdk.getState()!.shop.shopItems.find(s => re.test(s.name));
                if (!st || st.buyPrice > MAX_ARROW_PRICE) { console.log(`${name}: stock ${st?.count ?? 0} at ${st?.buyPrice ?? '?'} gp, stopping`); break; }
                const n = Math.min(st.count, 50, Math.floor((h.count(/^coins$/i) - 100) / Math.max(1, st.buyPrice)));
                if (n <= 0 || !(await bot.buyFromShop(re, n)).success) break;
                await sdk.waitForTicks(1);
            }
        }
        console.log(`arrows: bought ${arrows() - before} (had ${coins} gp, ${h.count(/^coins$/i)} left)`);
        await bot.closeShop();
        await gear();
        await bank();
    }

    // Pick up the nearest herb/rune or our own arrows (arrows from further away: they land under the target).
    async function lootOne(): Promise<boolean> {
        const g = sdk.getState()!.groundItems.filter(g => !badPiles.has(`${g.x},${g.z},${g.id}`) && g.reachable !== false
            && (LOOT.test(g.name) && g.distance <= 10 || ARROWS.test(g.name) && g.distance <= 16))
            .sort((a, b) => a.distance - b.distance)[0];
        if (!g) return false;
        const before = h.count(/^herb$/i);
        const r = await bot.pickupItem(g);
        herbs += h.count(/^herb$/i) - before;
        if (r.success === false) badPiles.add(`${g.x},${g.z},${g.id}`);
        if (ARROWS.test(g.name)) await gear();
        return true;
    }

    // Before leaving the druids for any reason, sweep up the arrows still lying around.
    async function sweep() {
        for (let i = 0; i < 25 && hp() > 10 && !me().isDead; i++) if (!(await lootOne())) break;
    }

    async function trip() {
        const why = await fight();
        if (underground()) await sweep();
        return why;
    }

    async function fight() {
        if (!underground()) {
            for (let i = 0; i < 6 && !(await h.walk(LADDER, 'dungeon ladder', 2)); i++);
            await h.climb('down', /ladder/i);
            if (!underground()) throw new Error(`not underground at ${h.pos()}`);
        }
        let misses = 0;
        while (Date.now() < deadline && misses < 40) {
            if (me().isDead) throw new Error('died');
            if (hp() < maxHp() * 0.5) { if (!h.has(FOOD)) return 'hp low'; await bot.eatFood(FOOD); continue; }
            if (h.freeSlots() <= 1) return 'full';
            if (arrows() < 40) return 'arrows low';
            if (!worn(ARROWS)) await gear();
            if (Math.hypot(me().worldX - DRUIDS.x, me().worldZ - DRUIDS.z) > 12) {
                if (!(await h.walk(DRUIDS, 'druids', 4))) misses += 5;
                continue;
            }
            // Loot first: herbs and runes the druids dropped, then our arrows.
            if (await lootOne()) continue;
            // Whatever is attacking us first (black knights), else the nearest free druid.
            const t = sdk.getNearbyNpcs().filter(n => n.hp !== 0 && n.reachable !== false && n.distance <= 12
                && (/^chaos druid$/i.test(n.name) && !n.inCombat || (n.inCombat && n.distance <= 2 && /knight|ghost|skeleton|spider|bat/i.test(n.name))))
                .sort((a, b) => Number(b.inCombat) - Number(a.inCombat) || a.distance - b.distance)[0];
            if (!t) { misses++; await sdk.waitForTicks(3); continue; }
            if (!(await bot.attack(t)).success) { misses++; await sdk.waitForTicks(1); continue; }
            misses = 0;
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === t.index && n.hp !== 0) || s.player.hp < maxHp() * 0.5, 30_000).catch(() => {});
            if (!sdk.getNearbyNpcs().some(n => n.index === t.index && n.hp !== 0)) { kills++; await sdk.waitForTicks(2); }
            if (kills && kills % 25 === 0) console.log(`${kills} kills, ${herbs} herbs | arrows ${arrows()} hp ${hp()}`);
        }
        return misses >= 40 ? 'no targets' : 'time';
    }

    await bot.closeInterface();
    if (STEP === 'shop') { await shop(); return; }
    await bank();
    if (!worn(BOW) && !h.has(BOW)) {   // no oak/magic shortbow anywhere: take coins to Lowe's for an oak one
        if ((await bot.openBank()).success) {
            const gp = sdk.getBankItems().find(i => /^coins$/i.test(i.name));
            if (gp) await bot.withdrawItem(gp, Math.min(gp.count, 3000));
            await bot.closeBank();
        }
        await shop();
    }
    if (!worn(BOW) || arrows() < 40) { console.log(`not going: bow ${worn(BOW)}, arrows ${arrows()}`); return; }
    while (Date.now() < deadline) {
        const why = await trip();
        console.log(`trip over: ${why} | ${kills} kills, ${herbs} herbs | hp ${hp()} arrows ${arrows()}`);
        await bank();
        if (why === 'arrows low' && arrows() < 40) { console.log('out of arrows'); break; }
        if (why === 'no targets') break;
        // No food of its own (the fighters get the sharks): rest at the bank, about 1 HP a minute.
        if (!h.has(FOOD) && hp() < maxHp() * 0.85) {
            console.log(`resting from hp ${hp()}`);
            await sdk.waitForCondition(() => hp() >= maxHp() * 0.85, Math.max(1, deadline - Date.now())).catch(() => {});
        }
    }
    console.log(`done: ${kills} kills, ${herbs} herbs, arrows ${arrows()}`);
}, { timeout: (MINUTES + 20) * 60_000 });
