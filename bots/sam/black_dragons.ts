import { runScript } from '../../sdk/runner';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { helpers } from './lib';
import { geBuy } from '../shared/ge';

// Black dragons in Taverley Dungeon, behind the dusty-key gate (2924, 9803). Only two spawn here,
// at (2829, 9826) and (2835, 9824); level 227, 190 HP, respawn 60 ticks, weakest to stab (50).
// Dusty key: kill the Jailer (2933, 9693) for the jail key, unlock Velrak's cell (door 2931, 9690),
// and he hands it over. The key is untradeable, so sam keeps it in the inventory and the bank.
// Banks at Falador west, prays at the Taverley altar. Protect from Melee while fighting (prayer potions if banked).
// Hides go to the bank for samrange's ranged armour. Prayer potions and sharks come from the fleet's 1gp GE
// listings (test1, samfish): when the bank runs low it buys whatever is on sale, at most every 30 minutes.
// Food: a trip needs MIN_FOOD carried to start, and it leaves (even mid-fight) below LEAVE_FOOD (one black dragon
// can take 5 lobsters). "not enough food banked" sends black_loop.sh to green dragons, which fish their own.
//   STEP=key|hunt   FOOD=18 POTS=4 TRIPS=1 MIN_FOOD=12 LEAVE_FOOD=8 bun --env-file=bots/sam/bot.env bots/sam/black_dragons.ts
const STEP = process.env.STEP ?? 'hunt';
const FOOD = Number(process.env.FOOD ?? 18);
const POTS = Number(process.env.POTS ?? 4);
const TRIPS = Number(process.env.TRIPS ?? 1);
const EAT_AT = Number(process.env.EAT_AT ?? 55);
const LEAVE_FOOD = Number(process.env.LEAVE_FOOD ?? 8);
const MIN_FOOD = Number(process.env.MIN_FOOD ?? 12);
const FOOD_RE = /^(shark|lobster)$/i;
const POT_RE = /^prayer potion\(\d\)$/i;
const KEY = /^dusty key$/i;

const BANK = { x: 2946, z: 3368 };                 // Falador west
const LADDER = { x: 2884, z: 3397 };               // Taverley Dungeon entrance
const JAILER = { x: 2933, z: 9693 };
const VELRAK = { x: 2931, z: 9685 };
const GATE = { x: 2924, z: 9803 };
const ALTAR = { x: 2926, z: 3480 };            // Altar of Guthix (2925, 3483)
const LAIR = { x: 2832, z: 9825 };
const inLair = (x: number, z: number) => x >= 2810 && x <= 2855 && z >= 9805 && z <= 9845;
const underground = () => sdk_z() > 6000;
let sdk_z = () => 0;

const SHIELD = /^(dragonfire|anti-dragon) shield$/i;
const SCALE = /^blue dragon scale$/i;
const HELM = /^(rune|adamant) full helm$/i;
const KEEP = /^(dragonfire shield|anti-dragon shield|rune full helm|adamant full helm|dragon longsword|dusty key|lobster|shark|prayer potion\(\d\))$/i;
const LOOT = /^(dragon bones|black dragonhide|dragonhide|.*rune$|rune knife|rune longsword|adamant platebody|adamantite bar|adamant javelin|adamant dart\(p\)|uncut .*|coins)$/i;

const PROGRESS = join(import.meta.dir, 'black_progress.json');
type Progress = { kills: number; hides: number; trips: number; deaths: number };

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player;
    sdk_z = () => me().worldZ;
    const prayer = () => sdk.getSkill('Prayer')!;
    const p: Progress = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, 'utf-8')) : { kills: 0, hides: 0, trips: 0, deaths: 0 };
    const save = () => writeFileSync(PROGRESS, JSON.stringify(p, null, 2));
    const hideCount = () => h.count(/dragonhide$/i);
    // 2026-10-30: sam died walking out with no food, and the next trip went on as if nothing happened.
    const deathMsgs = () => h.messages().filter(m => /you are dead/i.test(m)).length;
    const deathsAtStart = deathMsgs();
    const died = () => me().isDead || deathMsgs() > deathsAtStart;
    const report = () => `${p.kills} kills, ${p.hides} hides banked, ${p.deaths} deaths | hp ${me().hp} food ${h.count(FOOD_RE)} prayer ${prayer().level} pots ${drinkable().length}`;

    // GE buys arrive as bank notes, which match POT_RE but cannot be drunk: only count real potions.
    const drinkable = () => sdk.getInventory().filter(i => POT_RE.test(i.name) && i.optionsWithIndex.some(o => /drink/i.test(o.text)));

    async function protect(on: boolean) {
        if (on && prayer().level === 0) return;
        for (let i = 0; i < 4 && sdk.isPrayerActive('protect_from_melee') !== on; i++) {
            await sdk.sendTogglePrayer('protect_from_melee');
            await sdk.waitForTicks(1);
        }
    }
    async function topUp() {
        if (prayer().level > 20 || !(drinkable().length > 0)) return;
        // Fewest doses first so empty vials don't pile up.
        const pot = drinkable().sort((a, b) => a.name.localeCompare(b.name))[0]!;
        const opt = pot.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (opt) await sdk.sendUseItem(pot.slot, opt.opIndex);
        await sdk.waitForTicks(2);
        for (const v of sdk.getInventory().filter(i => /^vial$/i.test(i.name))) await sdk.sendDropItem(v.slot);
    }
    async function eat() {
        if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
    }
    // Eat back to near full before going down. sam once reached the bank on 18 HP (the armour by the ladder),
    // went straight back in and died before the gate.
    async function healUp() {
        const max = sdk.getSkill('Hitpoints')!.baseLevel;
        for (let i = 0; i < 12 && me().hp < max * 0.9 && h.has(FOOD_RE); i++) { await bot.eatFood(FOOD_RE); await sdk.waitForTicks(2); }
    }

    let stock = { food: 999, pots: 999 }, lastGE = 0;
    // Buys what the fleet has listed when the bank runs low. Returns true when anything came in.
    async function restockGE() {
        if (Date.now() - lastGE < 30 * 60_000 || (stock.pots >= POTS * 3 && stock.food >= 100)) return false;
        lastGE = Date.now();
        const wants = [{ re: /^prayer potion\(4\)$/i, amount: 60 }, { re: /^prayer potion\(3\)$/i, amount: 60 }];
        if (stock.food < 100) wants.push({ re: /^shark$/i, amount: 150 });
        try {
            const got = await geBuy(bot, sdk, wants);
            console.log('ge restock:', JSON.stringify(got));
            return Object.values(got).some(n => n > 0);
        } catch (e) { console.log('ge restock failed:', (e as Error).message); return null; }   // the trip stops
    }

    async function bank() {
        for (let i = 0; i < 10 && !(await h.walk(BANK, 'falador bank')); i++);
        const o = await bot.openBank();
        if (!o.success) { console.log('bank failed:', o.message); return false; }
        const hides = hideCount();
        for (const it of sdk.getInventory().filter(i => FOOD_RE.test(i.name) && i.count > 1)) await bot.depositItem(it, -1);
        for (const it of sdk.getInventory().filter(i => POT_RE.test(i.name) && !drinkable().includes(i))) await bot.depositItem(it, -1);   // noted GE buys
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))]) {
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        }
        p.hides += hides - hideCount();
        const worn = (re: RegExp) => h.has(re) || sdk.getEquipment().some(e => re.test(e.name));
        if (!worn(KEY) && sdk.getBankItems().some(i => KEY.test(i.name))) await bot.withdrawItem(KEY, 1).catch(() => {});
        if (!worn(SHIELD)) await bot.withdrawItem(SHIELD, 1).catch(() => {});
        if (!worn(/^dragon longsword$/i)) await bot.withdrawItem(/^dragon longsword$/i, 1).catch(() => {});
        if (!worn(HELM) && sdk.getBankItems().some(i => HELM.test(i.name))) await bot.withdrawItem(HELM, 1).catch(() => {});
        for (const food of [/^shark$/i, /^lobster$/i]) {
            const need = FOOD - h.count(FOOD_RE);
            if (need > 0 && sdk.getBankItems().some(i => food.test(i.name))) await bot.withdrawItem(food, need).catch(() => {});
        }
        for (let dose = 4; dose >= 1 && drinkable().length < POTS; dose--) {
            const re = new RegExp(`^prayer potion\\(${dose}\\)$`, 'i');
            const it = sdk.getBankItems().find(i => re.test(i.name));
            if (it) await bot.withdrawItem(it, Math.min(it.count, POTS - drinkable().length)).catch(() => {});
        }
        const inBank = sdk.getBankItems().filter(i => FOOD_RE.test(i.name)).reduce((n, i) => n + i.count, 0);
        stock = { food: inBank, pots: sdk.getBankItems().filter(i => POT_RE.test(i.name)).reduce((n, i) => n + i.count, 0) };
        await bot.closeBank();
        save();
        console.log(`banked ${hides} hides | food ${h.count(FOOD_RE)}, food in bank ${inBank}, pots in bank ${stock.pots} | ${report()}`);
        return true;
    }

    async function gearUp() {
        if (h.has(SHIELD)) await bot.equipItem(SHIELD);
        if (h.has(HELM)) await bot.equipItem(HELM);
        if (h.has(/^dragon longsword$/i)) await bot.equipItem(/^dragon longsword$/i);
        const cs = sdk.getState()?.combatStyle;
        const stab = cs?.styles.find(s => /stab|lunge/i.test(s.name));
        if (stab && cs?.currentStyle !== stab.index) await sdk.sendSetCombatStyle(stab.index);
    }

    async function descend() {
        if (underground()) return true;
        for (let i = 0; i < 6 && !(await h.walk(LADDER, 'dungeon ladder', 2)); i++);
        await h.climb('down', /ladder/i);
        return underground();
    }
    async function ascend() {
        if (!underground()) return;
        for (let i = 0; i < 4 && !(await h.walk({ x: LADDER.x, z: LADDER.z + 6400 }, 'ladder up', 2)); i++);
        await h.climb('up', /ladder/i);
    }

    // The gate (2924, 9803) is a wall on the west edge of its tile: outside is x >= 2924, the dragons' side x <= 2923.
    // The pathfinder treats it as an ordinary door, so walks never cross it on their own.
    let inside = false;
    async function crossGate(goIn: boolean) {
        const from = goIn ? GATE.x : GATE.x - 1;
        for (let i = 0; i < 3 && !(me().worldX === from && me().worldZ === GATE.z); i++) await bot.walkTo(from, GATE.z, 0);
        const gate = (await sdk.scanNearbyLocs(4)).find(l => l.x === GATE.x && l.z === GATE.z);
        if (!gate) { await h.scan('no gate'); return false; }
        if (goIn) await bot.useItemOnLoc(KEY, gate);
        else await bot.interactLoc(gate, 1);
        await sdk.waitForCondition(() => goIn ? me().worldX < GATE.x : me().worldX >= GATE.x, 8_000).catch(() => {});
        inside = me().worldX < GATE.x;
        console.log(`gate ${goIn ? 'in' : 'out'}: ${h.pos()} | ${h.messages().slice(-1).join('')}`);
        return inside === goIn;
    }

    // Taverley's Altar of Guthix, a short walk north of the dungeon ladder.
    async function recharge() {
        if (prayer().level >= prayer().baseLevel) return;
        await h.walk(ALTAR, 'taverley altar', 2);
        const altar = (await sdk.scanNearbyLocs(6)).find(l => /altar/i.test(l.name) && l.optionsWithIndex.some(o => /pray/i.test(o.text)));
        if (altar) await bot.interactLoc(altar, /pray/i);
        await sdk.waitForCondition(() => prayer().level >= prayer().baseLevel, 8_000).catch(() => {});
        console.log(`prayer ${prayer().level}/${prayer().baseLevel}`);
    }

    async function getKey() {
        if (h.has(KEY)) return console.log('already have the dusty key');
        if (!(await descend())) throw new Error(`could not get into the dungeon: ${h.pos()}`);
        await h.walk(JAILER, 'jailer');
        for (let i = 0; i < 20 && !h.has(/^jail key$/i); i++) {
            const k = sdk.findGroundItem(/^jail key$/i);
            if (k && h.freeSlots() === 0) await bot.eatFood(FOOD_RE);
            if (k) { await bot.pickupItem(k); continue; }
            const j = sdk.findNearbyNpc(/^jailer$/i);
            if (!j) { await sdk.waitForTicks(10); continue; }
            await bot.attack(j);
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === j.index && n.hp !== 0), 30_000).catch(() => {});
            await sdk.waitForTicks(2);
        }
        if (!h.has(/^jail key$/i)) throw new Error('no jail key');
        const doors = (await sdk.scanNearbyLocs(10)).filter(l => /door/i.test(l.name) && l.x === 2931)
            .sort((a, b) => Math.abs(a.z - VELRAK.z) - Math.abs(b.z - VELRAK.z));
        const door = doors[0];
        if (!door) { await h.scan('no cell door'); throw new Error('no cell door'); }
        await h.walk({ x: door.x, z: door.z + 1 }, 'cell door', 1);
        await bot.useItemOnLoc(/^jail key$/i, door);
        await sdk.waitForCondition(() => me().worldZ < door.z, 8_000).catch(() => {});
        console.log(`cell: ${h.pos()} | ${h.messages().slice(-2).join(' | ')}`);
        await h.talk(/^velrak/i, [/explore/i, /yes please/i]);
        console.log(`dusty key: ${h.has(KEY)}`);
        // Out of the cell again (the door opens from inside without a key).
        const inner = (await sdk.scanNearbyLocs(6)).find(l => l.x === door.x && l.z === door.z);
        if (inner) await bot.interactLoc(inner, 1);
        await sdk.waitForCondition(() => me().worldZ >= door.z, 8_000).catch(() => {});
        if (!h.has(KEY)) throw new Error('Velrak did not give the key');
    }

    // Blue dragon scales spawn on the way to the lair (2902-2910, 9796-9809), inside the gate. Banked, they go to
    // test1 on the GE for antifires. Protection is up: the blue dragons here are aggressive.
    async function grabScales() {
        let got = 0;
        for (let i = 0; i < 8 && h.freeSlots() > 3; i++) {
            const g = sdk.getState()!.groundItems.filter(g => SCALE.test(g.name) && g.x <= 2912 && g.z >= 9794 && g.z <= 9811)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!g) break;
            await protect(true);
            const before = h.count(SCALE);
            await bot.pickupItem(g);
            got += h.count(SCALE) - before;
        }
        if (got) console.log(`scales: +${got} (carrying ${h.count(SCALE)})`);
    }

    async function huntLoop() {
        let misses = 0;
        while (misses < 60) {
            if (me().isDead || !underground()) return 'dead';
            // Without Protect from Melee a black dragon eats a whole inventory of sharks: never fight without it.
            if (prayer().level <= 12 && !(drinkable().length > 0)) return 'prayer low';
            if (me().hp < EAT_AT) { if (!h.has(FOOD_RE)) return 'no food'; await bot.eatFood(FOOD_RE); continue; }
            await topUp();
            // Leave even mid-fight (an aggressive dragon always picks up sam after a kill): protection stays on out.
            if (h.count(FOOD_RE) < LEAVE_FOOD) return 'food low';
            if (h.freeSlots() === 0 && !h.has(FOOD_RE)) return 'full';
            if (!inLair(me().worldX, me().worldZ)) { await h.walk(LAIR, 'lair', 4); misses++; continue; }

            const fighting = sdk.getNearbyNpcs().find(n => /^black dragon$/i.test(n.name) && n.inCombat && n.distance <= 2);
            const d = fighting ?? sdk.getNearbyNpcs()
                .filter(n => /^black dragon$/i.test(n.name) && !n.inCombat && n.hp !== 0 && n.reachable !== false)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!d) { misses++; await protect(false); await sdk.waitForTicks(5); continue; }
            await protect(true);
            if (!(await bot.attack(d)).success) { misses++; await sdk.waitForTicks(2); continue; }
            misses = 0;
            let tx = d.x, tz = d.z, dead = false;
            await sdk.waitForCondition(s => {
                if (s.player.hp < EAT_AT || s.player.isDead || prayer().level <= 10) return true;
                const c = s.nearbyNpcs.find(n => n.index === d.index);
                if (c && c.hp !== 0) { tx = c.x; tz = c.z; return false; }
                dead = true;
                return true;
            }, 120_000).catch(() => {});
            if (!dead) continue;
            p.kills++;
            await protect(false);
            await sdk.waitForCondition(s => s.groundItems.some(g => LOOT.test(g.name) && Math.abs(g.x - tx) <= 3 && Math.abs(g.z - tz) <= 3), 6_000).catch(() => {});
            for (let i = 0, fails = 0; i < 20 && fails < 4; i++) {
                const g = sdk.getState()!.groundItems.find(g => LOOT.test(g.name) && Math.abs(g.x - tx) <= 3 && Math.abs(g.z - tz) <= 3);
                if (!g) break;
                if (me().combat.inCombat) await protect(true);
                await eat();
                if (h.freeSlots() === 0 && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
                if (h.freeSlots() === 0) break;
                const n = sdk.getInventory().length;
                const r = await bot.pickupItem(g);
                if (!r.success || sdk.getInventory().length === n) fails++;
            }
            save();
            console.log(`kill ${p.kills}: hp ${me().hp}, food ${h.count(FOOD_RE)}, hides ${hideCount()}, prayer ${prayer().level}, pots ${drinkable().length}`);
        }
        return 'no dragons';
    }

    console.log('start:', report());
    await bot.closeInterface();
    if (STEP === 'key') {
        if (!underground()) await bank();
        await gearUp();
        await getKey();
        await ascend();
        await bank();
        return;
    }
    for (let trip = 0; trip < TRIPS; trip++) {
        if (!inLair(me().worldX, me().worldZ)) {
            if (underground()) await ascend();   // after a restart: start clean from the bank
            if (died()) { console.log(`trip ${trip} over: dead before the trip | ${report()}`); break; }
            if (!underground()) {
                // Food barely goes down with prayer up, so the bank is only for full packs and restocks.
                const restocked = await restockGE();
                if (restocked === null) break;
                if (restocked || h.count(FOOD_RE) < MIN_FOOD || h.freeSlots() < 4 || !h.has(KEY) || !(h.has(SHIELD) || sdk.getEquipment().some(e => SHIELD.test(e.name))) || (!(drinkable().length > 0) && stock.pots > 0)) { if (!(await bank())) break; }
                await recharge();
                await gearUp();
                await healUp();
                if (!sdk.getEquipment().some(e => SHIELD.test(e.name))) { console.log('no anti-dragon shield worn: not going'); break; }
                if (h.count(FOOD_RE) < MIN_FOOD) { console.log(`not enough food banked (${h.count(FOOD_RE)} carried, ${stock.food} in bank)`); break; }
                if (!h.has(KEY)) { console.log('no dusty key: run STEP=key'); break; }
                if (h.count(FOOD_RE) < MIN_FOOD) { if (!(await bank())) break; }   // healing ate into the pack
                if (!(await descend())) { await h.scan('stuck at the ladder'); break; }
            }
            await eat();
            if (died()) { p.deaths++; save(); console.log(`trip ${trip} over: dead before the gate | ${report()}`); break; }
            if (!(await crossGate(true))) { await h.scan('stuck at the gate'); break; }
            await h.walk({ x: 2906, z: 9803 }, 'scales', 4);
            await grabScales();
        }
        let why: string;
        try { why = await huntLoop(); } catch (e) { await protect(false); throw e; }
        console.log(`trip ${trip} over: ${why} | ${report()}`);
        if (why === 'dead' || died()) {
            p.deaths++; save();
            await sdk.waitForCondition(s => !s.player.isDead, 30_000).catch(() => {});
            break;
        }
        // Keep Protect from Melee up on the way out: leaving with little food is when sam died.
        await topUp();
        await protect(true);
        const out = await crossGate(false);
        if (out) await ascend();
        await protect(false);
        if (died()) { p.deaths++; save(); console.log(`trip ${trip} over: dead on the way out | ${report()}`); break; }
        if (!out) { await h.scan('stuck inside the gate'); break; }
        p.trips++;
        save();
    }
    if (!underground() && !me().isDead) await bank();
    save();
    console.log('done:', report());
}, { timeout: 180 * 60_000 });
