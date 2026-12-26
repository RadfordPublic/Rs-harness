import { existsSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../shared/lib';

// test1: rune armour for another bot (default: rune full helm + rune kiteshield for sam = 5 bars = 5 runite ore + 40 coal).
//   TO=samherb PRODUCTS="Rune full helm,Rune chainbody"   who gets it, and what (Smithing 97: no platebody/legs)
//   STEP=all (default)  bank check -> coal -> runite (Lava Maze, Wilderness ~46) -> smelt -> smith -> give
//   STEP=coal | ore | smelt | smith | give   run one stage
// Runite: 2 rocks north-east of the Lava Maze; aggressive black knights there (lvl 33) ignore combat 80.
// sam takes the gift at its next Edgeville bank visit while bots/sam/GIFT_READY exists.
const STEP = process.env.STEP ?? 'all';
const TO = process.env.TO ?? 'sam';
const PRODUCTS = (process.env.PRODUCTS ?? 'Rune full helm,Rune kiteshield').split(',').map(p => p.trim());
const BAR_COST: Record<string, number> = { 'full helm': 2, 'kiteshield': 3, 'chainbody': 3, 'sq shield': 2, 'med helm': 1, 'platelegs': 3, 'plateskirt': 3, 'platebody': 5 };
const BARS = PRODUCTS.reduce((n, p) => n + (BAR_COST[p.replace(/^rune /i, '').toLowerCase()] ?? NaN), 0);
if (!BARS) throw new Error(`unknown product in ${PRODUCTS}`);

const AK_BANK = { x: 3269, z: 3167 };
const FURNACE = { x: 3274, z: 3186 };
const AK_MINE = { x: 3299, z: 3305 };
const EDGE_BANK = { x: 3094, z: 3491 };
const RUNITE = { x: 3059, z: 3884 };
const VARROCK_BANK = { x: 3185, z: 3436 };
const ANVIL = { x: 3189, z: 3424 };
const READY = join(import.meta.dir, '..', TO, 'GIFT_READY');

const ORE = /^runite ore$/i, BAR = /^runite bar$/i, COAL = /^coal$/i;
const FOOD = /^(shark|swordfish|lobster|tuna|salmon|trout|bass|monkfish)$/i;
const KEEP = /pickaxe|^hammer$|^coins$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player;
    const hp = () => sdk.getSkill('Hitpoints')?.level ?? 99;
    const near = (t: Pt, d: number) => Math.hypot(me().worldX - t.x, me().worldZ - t.z) <= d;
    const banked = (re: RegExp) => sdk.getBankItems().filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);
    const stock = { ore: 0, bar: 0, coal: 0, made: 0 };

    // Long walks (Al Kharid <-> Edgeville <-> Wilderness) need several walkTo legs.
    async function go(t: Pt, label: string, tol = 3) {
        // The herb loop can leave test1 among the chaos druids in Edgeville Dungeon: out by the ladder first.
        if (me().worldZ > 9000 && t.z < 9000) {
            for (let i = 0; i < 4 && !near({ x: 3096, z: 9867 }, 3); i++) await h.walk({ x: 3096, z: 9867 }, 'dungeon ladder', 2);
            await h.climb('up', /ladder/i);
        }
        if (t.x < 3268 && me().worldX >= 3268 && me().worldZ < 3300) await h.tollGate('west');
        if (t.x >= 3268 && me().worldX < 3268 && t.z < 3300) await h.tollGate('east');
        for (let i = 0; i < 10 && !near(t, tol + 1); i++) await h.walk(t, label, tol);
        if (!near(t, tol + 1)) throw new Error(`could not reach ${label} from ${h.pos()}`);
    }

    async function bank(at: Pt, label: string, withdraw: [RegExp, number, boolean?][] = []) {
        await go(at, label);
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))])
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        for (const [re, n] of withdraw) {
            const it = sdk.getBankItems().find(i => re.test(i.name));
            if (it && n > 0) await bot.withdrawItem(it, Math.min(n, it.count));
        }
        Object.assign(stock, { ore: banked(ORE), bar: banked(BAR), coal: banked(COAL), made: PRODUCTS.filter(p => banked(new RegExp(`^${p}$`, 'i'))).length });
        console.log(`BANK ${label}: ${JSON.stringify(stock)} | food ${banked(FOOD)} | inv ${sdk.getInventory().map(i => `${i.name}x${i.count}`).join(',')}`);
        await bot.closeBank();
    }
    const oreNeeded = () => stock.made ? 0 : Math.max(0, BARS - stock.bar - stock.ore);
    const coalNeeded = () => stock.made ? 0 : Math.max(0, (BARS - stock.bar) * 8 - stock.coal);

    async function eat() {
        const f = sdk.getInventory().find(i => FOOD.test(i.name));
        if (f) await bot.eatFood(f);
        return !!f;
    }

    async function coal() {
        while (coalNeeded() > 0) {
            await go(AK_MINE, 'al kharid mine', 4);
            const want = Math.min(coalNeeded(), h.freeSlots());
            let fails = 0;
            while (h.count(COAL) < want && fails < 30) {
                const rock = (await sdk.scanNearbyLocs(25)).filter(l => /coal/i.test(l.name) && l.reachable !== false
                    && l.optionsWithIndex.some(o => /^mine$/i.test(o.text))).sort((a, b) => a.distance - b.distance)[0];
                if (!rock) { fails++; await sdk.waitForTicks(5); continue; }
                const before = h.count(COAL);
                await bot.interactLoc(rock, /^mine$/i);
                await sdk.waitForCondition(() => h.count(COAL) > before, 20_000).catch(() => {});
                fails = h.count(COAL) > before ? 0 : fails + 1;
            }
            console.log(`coal: ${h.count(COAL)}/${want}`);
            await bank(AK_BANK, 'al kharid bank');
            if (fails >= 30) throw new Error('no coal rocks at Al Kharid mine');
        }
    }

    // One trip: wait at the two rocks until the inventory holds what's still needed.
    async function ore() {
        if (!oreNeeded()) return;
        await bank(EDGE_BANK, 'edgeville bank', [[FOOD, 10]]);
        const want = oreNeeded();
        await go(RUNITE, 'runite rocks', 3);
        const started = Date.now();
        while (h.count(ORE) < want && Date.now() - started < 60 * 60_000) {
            if (hp() < 40 && !(await eat()) && hp() < 30) { console.log(`low HP ${hp()}, no food: leaving`); break; }
            if (!near(RUNITE, 8)) await go(RUNITE, 'runite rocks', 3);
            const rocks = (await sdk.scanNearbyLocs(8)).filter(l => Math.hypot(l.x - RUNITE.x, l.z - RUNITE.z) <= 2
                && l.optionsWithIndex.some(o => /^mine$/i.test(o.text)));
            if (!rocks.length) { await sdk.waitForTicks(10); continue; }
            const before = h.count(ORE);
            await bot.interactLoc(rocks[0], /^mine$/i);
            // Bronze pickaxe on runite: many swings per ore, the rock depletes after one.
            await sdk.waitForCondition(() => h.count(ORE) > before || hp() < 40, 90_000).catch(() => {});
            if (h.count(ORE) > before) console.log(`runite ore ${h.count(ORE)}/${want} | ${((Date.now() - started) / 60_000).toFixed(1)} min | HP ${hp()}`);
        }
        await bank(EDGE_BANK, 'edgeville bank');
    }

    async function smelt() {
        while (!stock.made && stock.bar < BARS && stock.ore > 0) {
            const n = Math.min(2, stock.ore, BARS - stock.bar);
            if (stock.coal < n * 8) throw new Error(`smelt: need ${n * 8} coal, have ${stock.coal}`);
            await bank(AK_BANK, 'al kharid bank', [[ORE, n], [COAL, n * 8]]);
            await go(FURNACE, 'furnace', 2);
            const furnace = sdk.findNearbyLoc(/furnace/i, { withOption: /smelt/i });
            if (!furnace) throw new Error('no furnace');
            for (let i = 0; i < 6 && h.has(ORE); i++) {
                const o = sdk.findInventoryItem(ORE)!, before = h.count(ORE);
                await sdk.sendUseItemOnLoc(o.slot, furnace.x, furnace.z, furnace.id);
                await sdk.waitForTicks(2);
                if (sdk.getState()?.dialog.isOpen) await sdk.clickDialogByText(/rune/i).catch(() => sdk.sendClickDialog(0));
                await sdk.waitForCondition(() => h.count(ORE) < before, 10_000).catch(() => {});
                await bot.dismissBlockingUI();
            }
            console.log(`smelted: ${h.count(BAR)} runite bar, ${h.count(ORE)} ore left`);
            await bank(AK_BANK, 'al kharid bank');
        }
    }

    async function smith() {
        if (STEP !== 'smith' && stock.made === PRODUCTS.length) return;   // asked for by name: make another
        await bank(VARROCK_BANK, 'varrock west bank', [[BAR, BARS]]);
        await go(ANVIL, 'varrock anvil', 2);
        for (const p of PRODUCTS) {
            for (let tries = 0; tries < 4 && !h.has(new RegExp(`^${p}$`, 'i')); tries++) {
                const r = await bot.smithAtAnvil(p);
                if (!r.success) { console.log(`smith ${p}: ${r.message}`); await bot.dismissBlockingUI(); await sdk.waitForTicks(3); }
            }
            console.log(`${p}: ${h.has(new RegExp(`^${p}$`, 'i')) ? 'made' : 'FAILED'}`);
        }
        await bank(VARROCK_BANK, 'varrock west bank');
    }

    async function give() {
        await bank(EDGE_BANK, 'edgeville bank', PRODUCTS.map(p => [new RegExp(`^${p}$`, 'i'), 1] as [RegExp, number]));
        const items = PRODUCTS.filter(p => h.has(new RegExp(`^${p}$`, 'i'))).map(item => ({ item, amount: 1 }));
        if (!items.length) throw new Error('nothing to give');
        // One gift at a time: wait for any other bot's hand-off to finish.
        for (let i = 0; existsSync(READY) && i < 360; i++) await sdk.waitForTicks(50);
        writeFileSync(READY, `test1 ${new Date().toISOString()} ${JSON.stringify(items)}\n`);
        const res = await bot.serveTrades({
            from: new RegExp(`^${TO}$`, 'i'), give: items, maxTrades: 1, timeout: 3 * 60 * 60_000,
            onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
        });
        console.log(`serveTrades: ${res.success} ${res.message ?? ''}`);
        if (items.every(g => !h.has(new RegExp(`^${g.item}$`, 'i')))) rmSync(READY, { force: true });
    }

    const steps: Record<string, () => Promise<void>> = {
        coal, ore, smelt, smith, give,
        async all() {
            await coal();
            for (let trip = 0; oreNeeded() > 0 && trip < 6; trip++) await ore();
            if (oreNeeded()) throw new Error(`still need ${oreNeeded()} runite ore`);
            await smelt(); await smith(); await give();
        },
    };
    if (!steps[STEP]) throw new Error(`unknown STEP=${STEP}`);
    // The herb loop banks everything, so the tools may be in the bank.
    // Coins too: the Al Kharid toll gate costs 10gp each way.
    const tools = ([[/pickaxe$/i, 1], [/^hammer$/i, 1], [/^coins$/i, 1000]] as [RegExp, number][]).filter(([re]) => h.count(re) < 50);
    await bank(me().worldX >= 3268 && me().worldZ < 3300 ? AK_BANK : EDGE_BANK, 'start bank', tools);
    for (const [re] of [[/pickaxe$/i], [/^hammer$/i]] as [RegExp][])
        if (!h.has(re)) throw new Error(`no ${re.source} in the inventory or the bank`);
    await steps[STEP]();
    console.log(`DONE ${STEP} ${JSON.stringify(stock)}`);
}, { timeout: 10 * 60 * 60_000 });
