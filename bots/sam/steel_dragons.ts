import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../shared/lib';
import { loadProgress, saveProgress } from '../shared/progress';
import { DOCKS, sail } from '../shared/ship';

// Steel dragons in Brimhaven Dungeon for the dragon platelegs (1 in 256; iron dragons 1 in 512). Protect from Melee stops their
// bite and the shield caps the breath at 5, but several dragons breathe at once, so food decides how long a trip lasts. steel_dragons_loop.sh repeats it.
// Out: Seers' bank, the Ardougne ship, 875gp to Saniboch, vines, stepping stones, two more vines. Back: Camelot Teleport.
//   bun --env-file=bots/sam/bot.env bots/sam/steel_dragons.ts        STEP=home only teleports out
const FOOD = 16, POTS = 4, EAT_AT = 55, LEAVE_AT = 40;
const SEERS: Pt = { x: 2725, z: 3491 }, CANIFIS: Pt = { x: 3512, z: 3480 }, TREE: Pt = { x: 2745, z: 3152 };
const CAMELOT_TELEPORT = 1174;   // content/pack/interface.pack
const FOOD_RE = /^shark$/i, POT = /^prayer potion\(\d\)$/i, LEGS = /^dragon platelegs$/i, DRAGON = /^(steel|iron) dragon$/i, AXE = /^rune axe$/i;
const WEAR = [/^abyssal whip$/i, /^dragonfire shield$/i, /^dragon med helm$/i, /^amulet of strength$/i, /^rune platebody$/i, /^(rune|dragon) platelegs$/i];
const BOOSTS = [['Attack', /^super attack\(\d\)$/i], ['Strength', /^super strength\(\d\)$/i]] as const;
const LOOT = /^(dragon (platelegs|plateskirt|spear|med helm)|shield left half|half of a key|dragonstone|rune (?!essence|dart).*|runite bar|adamant kiteshield|(blood|soul|law|death|nature) rune|coins|uncut .*)$/i;
// Each barrier: walk to `from`, click the thing at `at`, and be past it.
const BARRIERS: { from: Pt; at: Pt; past: (p: Pt) => boolean }[] = [
    { from: { x: 2691, z: 9564 }, at: { x: 2690, z: 9564 }, past: p => p.x <= 2689 },
    { from: { x: 2649, z: 9562 }, at: { x: 2649, z: 9561 }, past: p => p.z <= 9558 },
    { from: { x: 2674, z: 9479 }, at: { x: 2675, z: 9479 }, past: p => p.x >= 2676 },
    { from: { x: 2693, z: 9482 }, at: { x: 2694, z: 9482 }, past: p => p.x >= 2695 },
];
const SPOTS: Pt[] = [{ x: 2712, z: 9439 }, { x: 2706, z: 9447 }, { x: 2722, z: 9456 }, { x: 2725, z: 9444 }];
const PROGRESS = `${import.meta.dir}/steel_dragons_progress.json`;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), p = loadProgress(PROGRESS, { kills: 0, steel: 0, trips: 0, loot: {} as Record<string, number> });
    const me = () => sdk.getState()!.player!, at = (): Pt => ({ x: me().worldX, z: me().worldZ });
    const near = (t: Pt, d: number) => Math.max(Math.abs(at().x - t.x), Math.abs(at().z - t.z)) <= d;
    const underground = () => at().z > 6000;
    const worn = (re: RegExp) => sdk.getEquipment().some(e => re.test(e.name));
    const prayer = () => sdk.getSkill('Prayer')!.level;
    const report = () => `${p.kills} dragons (${p.steel} steel) | hp ${me().hp} food ${h.count(FOOD_RE)} pots ${h.count(POT)} prayer ${prayer()}`;

    async function drink(re: RegExp) {
        const pot = sdk.getInventory().filter(i => re.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0];   // lowest dose first
        if (!pot) return;
        await sdk.sendUseItem(pot.slot, 1); await sdk.waitForTicks(3);
    }
    let eating = false;
    /** Food and prayer. Also runs on a timer during walks: the first dragon starts before sam gets there. */
    async function care() {
        if (eating || me().isDead) return;
        eating = true;
        try {
            if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
            if (prayer() < 25) await drink(POT);
        } finally { eating = false; }
    }
    async function go(t: Pt, label: string, d = 3) {
        const timer = setInterval(() => void care().catch(() => {}), 1_200);
        try { for (let i = 0; i < 8 && !near(t, d) && !me().isDead; i++) await h.walk(t, label, Math.max(0, d - 1)); }
        finally { clearInterval(timer); }
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    async function home() {
        const there = () => near({ x: 2757, z: 3478 }, 12);
        for (let i = 0; i < 8 && !there() && !me().isDead; i++) {
            await care();
            await sdk.sendClickComponent(CAMELOT_TELEPORT);
            await sdk.waitForCondition(there, 6_000).catch(() => {});
        }
        if (!there()) throw new Error(`stuck: no teleport from ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
        await bot.deactivateAllPrayers();
    }

    async function bank() {
        const where = near(CANIFIS, 30) ? CANIFIS : SEERS;
        await go(where, 'bank', 4);
        const o = await bot.openBank();
        if (!o.success) throw new Error(`stuck: bank won't open: ${o.message}`);
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
        const take = async (re: RegExp, n: number) => { if (sdk.getBankItems().some(i => re.test(i.name))) await bot.withdrawItem(re, n); };
        for (const w of WEAR) if (!worn(w)) await take(w, 1);
        await take(AXE, 1); await take(/^law rune$/i, 3); await take(/^air rune$/i, 15); await take(/^coins$/i, 2000);
        await take(/^super attack\(2\)$/i, 2);
        const dose = [3, 2, 1].find(d => sdk.getBankItems().some(i => i.name === `Super strength(${d})`));   // two or three doses last a trip
        if (dose) await take(new RegExp(`^super strength\\(${dose}\\)$`, 'i'), dose === 1 ? 2 : 1);
        await take(/^prayer potion\(3\)$/i, POTS); await take(FOOD_RE, FOOD);
        await bot.closeBank();
        for (const w of WEAR) if (h.has(w)) await bot.equipItem(w);
        for (let i = 0; i < 4 && me().hp < 80; i++) await bot.eatFood(FOOD_RE);
        console.log(`banked | ${report()}`);
        const missing = [...WEAR.filter(w => !worn(w)), ...[AXE, POT, FOOD_RE, /^law rune$/i, /^air rune$/i, /^coins$/i].filter(w => !h.has(w))];
        if (missing.length) throw new Error(`not going: missing ${missing.join(' ')}`);
        if (where === CANIFIS) await home();
    }

    async function enter() {
        await go(DOCKS.ardougne, 'the ship');
        await sail(bot, sdk, DOCKS.ardougne);
        await go(TREE, 'the dungeon entrance');
        for (let i = 0; i < 4 && !underground(); i++) {   // he wants paying every time
            await bot.interactNpc(/^saniboch$/i, /pay/i);
            await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {});
            await h.chat();
            const tree = (await sdk.scanNearbyLocs(8)).find(l => /^dungeon entrance$/i.test(l.name));
            if (tree) await bot.interactLoc(tree, 1);
            await sdk.waitForCondition(underground, 6_000).catch(() => {});
        }
        if (!underground()) { await h.scan('not let in'); throw new Error(`stuck: outside the dungeon: ${h.messages().slice(-2).join(' ')}`); }
        for (const b of BARRIERS) {
            for (let i = 0; i < 8 && !b.past(at()); i++) {   // vines can hold, and a slip on the stones lands back at the start
                await go(b.from, `the barrier at ${b.at.x},${b.at.z}`, 1);
                const loc = (await sdk.scanNearbyLocs(5)).find(l => l.x === b.at.x && l.z === b.at.z && l.optionsWithIndex.length);
                if (loc) await bot.interactLoc(loc, 1);
                await sdk.waitForCondition(() => b.past(at()), 15_000).catch(() => {});
                await sdk.waitForTicks(2);
            }
            if (!b.past(at())) { await h.scan('barrier'); throw new Error(`stuck: barrier ${b.at.x},${b.at.z} at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        }
    }

    async function loot(from: Pt) {
        const skip = new Set<string>(), key = (g: { id: number; x: number; z: number }) => `${g.id},${g.x},${g.z}`;
        for (let i = 0; i < 8; i++) {
            const g = sdk.getState()!.groundItems.filter(g => LOOT.test(g.name) && Math.abs(g.x - from.x) <= 4 && Math.abs(g.z - from.z) <= 4 && !skip.has(key(g)))
                .sort((a, b) => Number(LEGS.test(b.name)) - Number(LEGS.test(a.name)))[0];
            if (!g) return;
            await care();
            if (h.freeSlots() === 0 && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
            if (h.freeSlots() === 0) await drink(POT);   // a potion's last sip leaves a vial, so this only helps later
            const r = await bot.pickupItem(g);
            if (!r.success) { skip.add(key(g)); continue; }
            p.loot[g.name] = (p.loot[g.name] ?? 0) + (g.count ?? 1);
            console.log(`loot: ${g.name}`);
        }
    }

    async function hunt() {
        for (let spot = 0, idle = 0; ;) {
            if (me().isDead) return 'dead';
            if (h.has(LEGS)) return 'legs';
            await care();
            if (me().hp < LEAVE_AT) return 'health low';
            if (prayer() < 15 && !h.has(POT)) return 'out of prayer';
            for (const v of sdk.getInventory().filter(i => /^vial$/i.test(i.name))) await sdk.sendDropItem(v.slot);
            await bot.activatePrayer('protect_from_melee');
            for (const [skill, re] of BOOSTS) if (sdk.getSkill(skill)!.level < sdk.getSkill(skill)!.baseLevel + 4) await drink(re);
            // Single combat: whatever is on sam comes first, then steel, then the nearest.
            const mine = me().combat.targetIndex;
            const t = sdk.getNearbyNpcs().filter(n => DRAGON.test(n.name) && n.hp !== 0 && n.reachable !== false && n.distance <= 18)
                .sort((a, b) => Number(b.index === mine) - Number(a.index === mine) || Number(/steel/i.test(b.name)) - Number(/steel/i.test(a.name)) || a.distance - b.distance)[0];
            if (!t || idle > 5) {
                if (++idle > 40) return 'no targets';
                await go(SPOTS[spot++ % SPOTS.length]!, 'the next dragon', 4).catch(e => console.log(String(e)));
                if (t) idle = 0;
                continue;
            }
            if (!(await bot.attack(t)).success) { idle++; await sdk.waitForTicks(2); continue; }
            let from: Pt = { x: t.x, z: t.z }, died = false;
            await sdk.waitForCondition(s => {
                const n = s.nearbyNpcs.find(n => n.index === t.index);
                if (n) from = { x: n.x, z: n.z };
                if (n?.hp === 0 || n?.healthPercent === 0) died = true;
                return !n || died || s.player!.isDead || s.player!.hp < EAT_AT || prayer() < 25 || !sdk.isPrayerActive('protect_from_melee') || s.player!.combat.targetIndex !== t.index && !s.player!.combat.inCombat;
            }, 60_000).catch(() => {});
            if (!died) continue;
            idle = 0; p.kills++; if (/steel/i.test(t.name)) p.steel++;
            await sdk.waitForTicks(5);
            await loot(from);
            saveProgress(PROGRESS, p);
            if (p.kills % 5 === 0) console.log(`kill: ${report()}`);
        }
    }

    await bot.closeInterface();
    if (underground() || process.env.STEP === 'home') { await home(); if (process.env.STEP === 'home') return; }
    await bank();
    await enter();
    const began = Date.now(), before = p.kills, why = await hunt();
    p.trips++; saveProgress(PROGRESS, p);
    console.log(`trip over: ${why} | ${p.kills - before} in ${Math.round((Date.now() - began) / 60_000)} min | ${report()}`);
    if (why === 'dead') return;
    await home();
    if (why === 'legs') { await bot.equipItem(LEGS); console.log(`done: dragon platelegs reached after ${p.kills} dragons`); return; }
    if (why === 'no targets') throw new Error('stuck: no dragons');
    console.log('done: trip finished');
}, { timeout: 3 * 60 * 60_000 });
