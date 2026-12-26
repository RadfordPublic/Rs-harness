import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../shared/lib';

// The skills Lost City needs: Woodcutting 36, and Crafting 43 to cut the diamond for the market's door man (the quest
// itself wants 31). XP is 25x, so it takes 30 logs, 16 leather gloves and about 40 banked sapphires.
// Each part skips itself once its level is reached. Then: bots/sam/lost_city.ts with samherb's bot.env.
//   bun --env-file=bots/samherb/bot.env bots/samherb/lost_city_prep.ts
const FALADOR: Pt = { x: 2946, z: 3368 }, KHARID: Pt = { x: 3269, z: 3167 }, COWS: Pt = { x: 3253, z: 3285 };
const DOMMIK: Pt = { x: 3321, z: 3194 }, TANNER: Pt = { x: 3275, z: 3192 }, TAN_SOFT_ALL = 8686;   // tanner:com_93
const TREES = [
    { name: /^willow( tree)?$/i, level: 30, at: { x: 3087, z: 3235 } },
    { name: /^oak( tree)?$/i, level: 15, at: { x: 3102, z: 3243 } },
    { name: /^tree$/i, level: 1, at: { x: 3098, z: 3260 } },
];
const HIDE = /^cowhide$/i, LEATHER = /^leather$/i, GEM = /^uncut (sapphire|emerald)$/i, AXE = /^bronze axe$/i, COINS = /^coins$/i, LOG = /logs$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!;
    const lvl = (s: string) => sdk.getSkill(s)!.baseLevel;
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;
    async function go(t: Pt, label: string, d = 3) {
        for (let i = 0; i < 12 && !near(t, d); i++) await h.walk(t, label, d - 1);
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    /** Banks everything, then takes out the list. */
    async function bank(at: Pt, items: [RegExp, number][]) {
        await go(at, 'the bank');
        if (!(await bot.openBank()).success) throw new Error(`the bank won't open at ${h.pos()}`);
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
        for (const [re, n] of items) if (sdk.getBankItems().some(i => re.test(i.name))) await bot.withdrawItem(re, n);
        await bot.closeBank();
    }

    if (lvl('Woodcutting') < 36) {
        await bank(FALADOR, [[AXE, 1], [COINS, 2000]]);
        if (!h.has(AXE)) throw new Error('no bronze axe');
        for (let misses = 0; lvl('Woodcutting') < 36 && misses < 40;) {
            if (h.freeSlots() < 2) await bot.dropItem(LOG, 'all');
            const kind = TREES.find(t => t.level <= lvl('Woodcutting'))!;
            const tree = sdk.getNearbyLocs().filter(l => kind.name.test(l.name) && l.reachable !== false && l.distance < 15).sort((a, b) => a.distance - b.distance)[0];
            if (!tree) { misses++; if (!near(kind.at, 4)) await go(kind.at, 'the trees', 4); else await sdk.waitForTicks(5); continue; }
            if (!(await bot.chopTree(tree)).success) { misses++; await sdk.waitForTicks(2); }
        }
        console.log(`Woodcutting ${lvl('Woodcutting')}`);
        if (lvl('Woodcutting') < 36) throw new Error('stuck: no trees');
    }

    if (lvl('Crafting') < 20) {
        for (let i = 0; i < 28 && h.has(LOG); i++) await bot.dropItem(LOG, 'all');   // one kind of log at a time; the tools need the room
        for (let misses = 0; h.count(HIDE) + h.count(LEATHER) < 16 && misses < 40;) {
            const hide = sdk.getState()!.groundItems.filter(g => HIDE.test(g.name) && g.distance <= 8).sort((a, b) => a.distance - b.distance)[0];
            if (hide) { if (!(await bot.pickupItem(hide)).success) misses++; continue; }
            const cow = sdk.getNearbyNpcs().filter(n => /^cow$/i.test(n.name) && n.hp !== 0 && !n.inCombat && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (!cow || cow.distance > 15) { misses++; if (!near(COWS, 5)) await go(COWS, 'the cows', 5); else await sdk.waitForTicks(5); continue; }
            if (!(await bot.attack(cow)).success) { misses++; continue; }
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === cow.index && n.hp !== 0), 30_000).catch(() => {});
            await sdk.waitForTicks(3);
        }
        console.log(`${h.count(HIDE)} cowhides`);
        await go(DOMMIK, 'the crafting shop');
        if (!(await bot.openShop(/^dommik$/i)).success) throw new Error('the crafting shop would not open');
        for (const [re, n] of [[/^needle$/i, 1], [/^thread$/i, 10], [/^chisel$/i, 1]] as [RegExp, number][]) if (h.count(re) < n) await bot.buyFromShop(re, n);
        await bot.closeShop();
        if (h.has(HIDE)) {
            await go(TANNER, 'the tanner');
            await bot.interactNpc(/^(ellis|tanner)$/i, /trade/i);
            await sdk.waitForCondition(s => !!s.interface?.isOpen, 5_000).catch(() => {});
            await sdk.sendClickComponent(TAN_SOFT_ALL);
            await sdk.waitForCondition(() => h.has(LEATHER), 5_000).catch(() => {});
            await bot.closeInterface();
        }
        for (let i = 0; i < 30 && lvl('Crafting') < 20 && h.has(LEATHER); i++) { const r = await bot.craftLeather('gloves'); if (!r.success) console.log('gloves:', r.message); }
        console.log(`Crafting ${lvl('Crafting')}`);
        if (lvl('Crafting') < 20) throw new Error(`stuck: leather ran out at Crafting ${lvl('Crafting')}`);
    }

    for (let load = 0; load < 6 && lvl('Crafting') < 43; load++) {
        await bank(KHARID, [[/^chisel$/i, 1], [/^uncut sapphire$/i, 27]]);
        if (!h.has(/^chisel$/i) || !h.has(GEM)) throw new Error('no chisel or no gems');
        for (let i = 0; i < 40 && h.has(GEM); i++) {
            const n = h.count(GEM);
            await sdk.sendUseItemOnItem(sdk.findInventoryItem(/^chisel$/i)!.slot, sdk.findInventoryItem(GEM)!.slot);
            await sdk.waitForCondition(() => h.count(GEM) < n, 5_000).catch(() => {});
            await bot.dismissBlockingUI();
        }
        console.log(`Crafting ${lvl('Crafting')}`);
    }

    // What the quest's first steps need: an axe for the leprechaun's tree, food and a little money.
    await bank(KHARID, [[AXE, 1], [COINS, 1000], [/^shark$/i, 10]]);
    if (!h.has(AXE)) throw new Error('no axe for the quest');
    console.log(`done: Woodcutting ${lvl('Woodcutting')}, Crafting ${lvl('Crafting')}`);
}, { timeout: 60 * 60_000 });
