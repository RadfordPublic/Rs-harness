import { runScript } from '../../sdk/runner';
import { readFileSync, writeFileSync, existsSync, rmSync, renameSync } from 'fs';
import { join } from 'path';
import { helpers } from './lib';

// King Black Dragon (level 276, 240 HP, respawn 150 ticks, stab def 70 vs slash/crush 90).
// Route (server map data): the Wilderness ladder at (3017, 3849) drops straight to (3069, 10255) in the
// Lava Maze dungeon, next to the lever (3067, 10253) that teleports into the lair (2717, 9802).
// Out: the lair lever (2717, 9801) -> (3067, 10254), ladder (3069, 10256) -> surface (3016, 3849).
// The anti-dragon shield caps fire breath at 15 and the special breaths at 10; Protect from Melee
// stops the melee. Every kill drops dragon bones + black dragonhide: both are banked (Prayer is 99).
// Prayer potions are taken if the bank has them. Progress in kbd_progress.json.
//   FOOD=20 POTS=4 TRIPS=1 bun bots/sam/kbd.ts
const FOOD = Number(process.env.FOOD ?? 20);
const POTS = Number(process.env.POTS ?? 4);
const TRIPS = Number(process.env.TRIPS ?? 1);
const EAT_AT = Number(process.env.EAT_AT ?? 60);
const LEAVE_FOOD = Number(process.env.LEAVE_FOOD ?? 4);
const FOOD_RE = /^(shark|lobster)$/i;
const POT_RE = /^prayer potion\(\d\)$/i;
// From test1 (herb/kbd_pots.ts): how many of each to take per trip.
const BOOSTS = [
    { re: /^super attack\(\d\)$/i, n: Number(process.env.SUPER_ATT ?? 1), skill: 'Attack' },
    { re: /^super strength\(\d\)$/i, n: Number(process.env.SUPER_STR ?? 1), skill: 'Strength' },
    { re: /^antipoison\(\d\)$/i, n: Number(process.env.ANTIPOISON ?? 2), skill: '' },
];
const SHARKS_READY = join(import.meta.dir, 'SHARKS_READY');
const GIFT_READY = join(import.meta.dir, 'GIFT_READY');

const BANK = { x: 3094, z: 3492 };                     // Edgeville
const MONASTERY_LADDER = { x: 3057, z: 3484 };
const ALTAR = { x: 3052, z: 3497 };
const LADDER_DOWN = { x: 3017, z: 3850 };              // Wilderness ~41, loc "wildymirrorladdertop1"
const ROUTE_OUT = [{ x: 3094, z: 3530 }, { x: 3080, z: 3620 }, { x: 3050, z: 3720 }, { x: 3025, z: 3800 }, LADDER_DOWN];
const ROUTE_BACK = [{ x: 3025, z: 3800 }, { x: 3050, z: 3720 }, { x: 3080, z: 3620 }, { x: 3094, z: 3530 }, BANK];
const inLair = (x: number, z: number) => x >= 2690 && x <= 2750 && z >= 9790 && z <= 9850;

const SHIELD = /^(dragonfire|anti-dragon) shield$/i;
const MELEE = /(longsword|scimitar|sword|mace|dagger|battleaxe|whip|silverlight)$/i;
const HELM = /^(rune|adamant) full helm$/i;   // adamant until test1 smiths another rune one
const KEEP = /^(dragonfire shield|anti-dragon shield|rune full helm|silverlight|dragon longsword|lobster|shark|(prayer potion|super attack|super strength|antipoison)\(\d\))$/i;
const LOOT = /^(dragon bones|black dragonhide|rune longsword|adamant platebody|dragon med helm|.*rune$|rune axe|adamantite bar|runite bar|coal|iron ore|yew logs|amulet of strength|shark|.*oyster pearls?|mithril battleaxe|uncut .*|.*(key|half).*|loop half|tooth half|clue scroll|coins)$/i;

const PROGRESS = join(import.meta.dir, 'kbd_progress.json');
type Progress = { kills: number; trips: number; deaths: number; loot: Record<string, number> };

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player;
    const inDungeon = () => me().worldZ > 10200 && me().worldZ < 10300 && me().worldX > 3000 && me().worldX < 3080;
    // A full C: drive left kbd_progress.json empty on 2026-11-28 and every round after it died on JSON.parse.
    const p: Progress = { kills: 0, trips: 0, deaths: 0, loot: {} };
    if (existsSync(PROGRESS)) {
        try { Object.assign(p, JSON.parse(readFileSync(PROGRESS, 'utf-8'))); }
        catch (e) { console.log(`progress file unreadable (${e}); starting fresh`); try { renameSync(PROGRESS, `${PROGRESS}.bad`); } catch {} }
    }
    const save = () => writeFileSync(PROGRESS, JSON.stringify(p, null, 2));
    const report = () => `${p.kills} kills, ${p.deaths} deaths | hp ${me().hp} food ${h.count(FOOD_RE)} pots ${h.count(POT_RE)} prayer ${prayer().level}`;
    const prayer = () => sdk.getSkill('Prayer')!;

    async function walkRoute(route: { x: number; z: number }[], label: string) {
        for (const pt of route) {
            if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
            let ok = false;
            for (let i = 0; i < 3 && !(ok = await h.walk(pt, `${label} ${pt.x},${pt.z}`, 3)); i++);
            if (!ok) return false;
        }
        return true;
    }

    async function useLoc(name: RegExp, op: RegExp, arrived: () => boolean, label: string) {
        for (let i = 0; i < 3 && !arrived(); i++) {
            const loc = (await sdk.scanNearbyLocs(8)).filter(l => name.test(l.name) && l.optionsWithIndex.some(o => op.test(o.text)))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!loc) { await h.scan(`no ${label}`); return false; }
            await bot.interactLoc(loc, op);
            await sdk.waitForCondition(arrived, 10_000).catch(() => {});
        }
        console.log(`${label}: ${arrived()} now ${me().worldX},${me().worldZ}`);
        return arrived();
    }

    async function enterLair() {
        if (!inDungeon() && !(await useLoc(/ladder/i, /climb[- ]down/i, inDungeon, 'ladder down'))) return false;
        return useLoc(/^lever$/i, /pull/i, () => inLair(me().worldX, me().worldZ), 'lever in');
    }

    async function leaveLair() {
        // The lever is at the lair's south end; walk there first (the KBD wanders up to 20 tiles north).
        // This can be a retreat mid-fight: protection stays on, and sam keeps moving (no stopping to eat).
        for (let i = 0; i < 8 && inLair(me().worldX, me().worldZ) && Math.hypot(me().worldX - 2717, me().worldZ - 9803) > 2; i++) {
            await protect(true);
            await bot.walkTo(2717, 9803, 1);
        }
        if (inLair(me().worldX, me().worldZ) && !(await useLoc(/^lever$/i, /pull/i, inDungeon, 'lever out'))) return false;
        await protect(false);
        return useLoc(/ladder/i, /climb[- ]up/i, () => me().worldZ < 4000, 'ladder up');
    }

    async function bank() {
        for (let i = 0; i < 10 && !(await h.walk(BANK, 'edgeville bank')); i++);
        const depositLoot = async () => {
            for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))]) {
                await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
            }
        };
        if ((existsSync(SHARKS_READY) || existsSync(GIFT_READY)) && h.freeSlots() < 4 && (await bot.openBank()).success) {
            await depositLoot();
            await bot.closeBank();
        }
        if (existsSync(SHARKS_READY)) {
            const t = await bot.trade('samfish', { want: [], requestTimeout: 60_000, timeout: 90_000, retryOnBusy: true });
            console.log(`sharks from samfish: ${t.success} ${t.message ?? ''}`);
            if (t.success) rmSync(SHARKS_READY, { force: true });
        }
        if (existsSync(GIFT_READY)) {
            const from = readFileSync(GIFT_READY, 'utf-8').trim().split(/\s+/)[0]!;
            const t = await bot.trade(from, { want: [], requestTimeout: 60_000, timeout: 90_000, retryOnBusy: true });
            console.log(`gift from ${from}: ${t.success} ${t.message ?? ''}`);
            if (t.success) rmSync(GIFT_READY, { force: true });
        }
        const o = await bot.openBank();
        if (!o.success) { console.log('bank failed:', o.message); return false; }
        for (const it of sdk.getInventory().filter(i => FOOD_RE.test(i.name) && i.count > 1)) await bot.depositItem(it, -1);
        await depositLoot();
        if (!h.has(SHIELD) && !sdk.getEquipment().some(e => SHIELD.test(e.name))) await bot.withdrawItem(SHIELD, 1).catch(() => {});
        if (!h.has(/^dragon longsword$/i) && !sdk.getEquipment().some(e => /^dragon longsword$/i.test(e.name))) await bot.withdrawItem(/^dragon longsword$/i, 1).catch(() => {});
        if (!h.has(HELM) && !sdk.getEquipment().some(e => HELM.test(e.name)) && sdk.getBankItems().some(i => HELM.test(i.name))) await bot.withdrawItem(HELM, 1).catch(() => {});
        // Fullest potions first.
        for (const dose of [4, 3, 2, 1]) {
            const need = POTS - h.count(POT_RE);
            const re = new RegExp(`^prayer potion\\(${dose}\\)$`, 'i');
            if (need > 0 && sdk.getBankItems().some(i => re.test(i.name))) await bot.withdrawItem(re, need).catch(() => {});
        }
        for (const b of BOOSTS) for (const dose of [4, 3, 2, 1]) {
            const need = b.n - h.count(b.re);
            const re = new RegExp(b.re.source.replace('\\d', String(dose)), 'i');
            if (need > 0 && sdk.getBankItems().some(i => re.test(i.name))) {
                const r = await bot.withdrawItem(re, need).catch(e => ({ success: false, message: String(e) }));
                console.log(`withdraw ${re}: ${r.message}`);
            }
        }
        for (const food of [/^shark$/i, /^lobster$/i]) {
            const need = FOOD - h.count(FOOD_RE);
            if (need > 0 && sdk.getBankItems().some(i => food.test(i.name))) await bot.withdrawItem(food, need).catch(() => {});
        }
        const inBank = sdk.getBankItems().filter(i => FOOD_RE.test(i.name)).reduce((n, i) => n + i.count, 0);
        await bot.closeBank();
        // Eat up, then cure any poison carried over from the last trip: sam walked to the altar at 8 hp poisoned and died.
        const max = sdk.getSkill('Hitpoints')!.baseLevel;
        for (let i = 0; i < 6 && me().hp < max - 20 && h.has(FOOD_RE); i++) await bot.eatFood(FOOD_RE);
        const hp0 = me().hp;
        await sdk.waitForTicks(35);   // a poison hit lands every 30 ticks
        if (me().hp < hp0 && h.has(BOOSTS[2]!.re)) await drink(BOOSTS[2]!.re, 'poisoned at the bank');
        for (let i = 0; i < 6 && me().hp < max - 20 && h.has(FOOD_RE); i++) await bot.eatFood(FOOD_RE);
        save();
        console.log(`banked | food ${h.count(FOOD_RE)}, lobsters in bank ${inBank} | ${report()}`);
        return true;
    }

    async function protect(on: boolean) {
        if (on && prayer().level === 0) return;
        // The KBD's defence makes ~80% of hits miss: +15% attack/strength prayers shorten each fight,
        // and fight length is what costs food (the shielded breath lands every attack).
        for (const pr of ['protect_from_melee', 'ultimate_strength', 'incredible_reflexes'] as const)
            for (let i = 0; i < 4 && sdk.isPrayerActive(pr) !== on; i++) {
                await sdk.sendTogglePrayer(pr);
                await sdk.waitForTicks(1);
            }
    }

    async function drinkIfLow() {
        if (prayer().level > 20 || !h.has(POT_RE)) return;
        const pot = sdk.getInventory().filter(i => POT_RE.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0]!;   // lowest dose first
        const opt = pot.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (!opt) return;
        await sdk.sendUseItem(pot.slot, opt.opIndex);
        await sdk.waitForCondition(() => prayer().level > 20, 4_000).catch(() => {});
        console.log(`drank ${pot.name}: prayer ${prayer().level}`);
    }

    async function drink(re: RegExp, label: string) {
        const pot = sdk.getInventory().filter(i => re.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0];   // lowest dose first
        const opt = pot?.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (!pot || !opt) return false;
        await sdk.sendUseItem(pot.slot, opt.opIndex);
        await sdk.waitForTicks(2);
        console.log(`drank ${pot.name} (${label})`);
        return true;
    }

    // Super attack/strength when the boost has worn down; antipoison on a new "poisoned" message.
    let poisonSeen = sdk.getState()!.gameMessages.filter(m => /poison/i.test(m.text)).reduce((t, m) => Math.max(t, m.tick), 0);
    async function boost() {
        for (const b of BOOSTS.filter(b => b.skill)) {
            const s = sdk.getSkill(b.skill)!;
            if (s.level <= s.baseLevel + 3 && h.has(b.re)) await drink(b.re, `${b.skill} ${s.level}`);
        }
        const msg = sdk.getState()!.gameMessages.filter(m => m.type === 0 && /you have been poisoned|poisoned/i.test(m.text) && m.tick > poisonSeen).pop();
        if (msg) { poisonSeen = msg.tick; await drink(BOOSTS[2]!.re, 'poisoned'); }
    }

    async function recharge() {
        if (prayer().level >= prayer().baseLevel) return;
        await h.walk(MONASTERY_LADDER, 'monastery ladder', 1);
        for (let i = 0; i < 3 && me().level === 0; i++) {
            const ladder = (await sdk.scanNearbyLocs(4)).find(l => /ladder/i.test(l.name) && l.optionsWithIndex.some(o => /climb/i.test(o.text)));
            if (!ladder) { await h.scan('no monastery ladder'); return; }
            await bot.interactLoc(ladder, /climb[- ]up/i);
            await sdk.waitForCondition(s => s.player.level === 1 || s.dialog.isOpen, 6_000).catch(() => {});
            if (sdk.getState()!.dialog.isOpen) await h.chat([/can i join your order/i]);
        }
        if (me().level !== 1) { console.log('could not get up the monastery ladder'); return; }
        await h.walk(ALTAR, 'altar', 1);
        const altar = (await sdk.scanNearbyLocs(5)).find(l => /altar/i.test(l.name) && l.optionsWithIndex.some(o => /pray/i.test(o.text)));
        if (altar) await bot.interactLoc(altar, /pray/i);
        await sdk.waitForCondition(() => prayer().level >= prayer().baseLevel, 8_000).catch(() => {});
        console.log(`prayer ${prayer().level}/${prayer().baseLevel}`);
        await h.walk(MONASTERY_LADDER, 'ladder top', 1);
        await h.climb('down', /ladder/i);
    }

    async function gearUp() {
        if (h.has(SHIELD)) console.log('shield:', (await bot.equipItem(SHIELD)).success);
        if (h.has(HELM)) console.log('helm:', (await bot.equipItem(HELM)).success);
        if (sdk.findInventoryItem(/^dragon longsword$/i)) await bot.equipItem(/^dragon longsword$/i);
        // Stab is its weakest side (70 vs 90): longsword Lunge.
        const cs = sdk.getState()?.combatStyle;
        const stab = cs?.styles.find(s => /stab|lunge/i.test(s.name));
        if (stab && cs?.currentStyle !== stab.index) await sdk.sendSetCombatStyle(stab.index);
    }

    let dropAt: { x: number; z: number } | null = null;
    const isDrop = (g: { x: number; z: number; name: string }) =>
        !!dropAt && LOOT.test(g.name) && Math.abs(g.x - dropAt.x) <= 3 && Math.abs(g.z - dropAt.z) <= 3;

    async function loot() {
        for (let i = 0, fails = 0; i < 20 && fails < 5; i++) {
            // Black hides, then the rest; bones last since they're only bank fodder now.
            const item = sdk.getState()!.groundItems.filter(isDrop)
                .sort((a, b) => Number(/bones/i.test(a.name)) - Number(/bones/i.test(b.name)) || Number(/hide/i.test(b.name)) - Number(/hide/i.test(a.name)))[0];
            if (!item) break;
            if (me().isDead) return;
            if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
            // Food is the trip's limit: only eat to make room below full HP, never for bones.
            if (h.freeSlots() === 0 && /bones/i.test(item.name)) break;
            if (h.freeSlots() === 0 && h.has(FOOD_RE) && !FOOD_RE.test(item.name) && me().hp <= sdk.getSkill('Hitpoints')!.baseLevel - 20) await bot.eatFood(FOOD_RE);
            if (h.freeSlots() === 0 && !sdk.getInventory().some(i => i.name.toLowerCase() === item.name.toLowerCase() && i.count > 1)) {
                console.log(`inventory full, leaving ${item.name}`); break;
            }
            const n = sdk.getInventory().reduce((t, i) => t + i.count, 0);
            const r = await bot.pickupItem(item);
            const got = sdk.getInventory().reduce((t, i) => t + i.count, 0) - n;
            if (!r.success || got <= 0) { fails++; continue; }
            p.loot[item.name] = (p.loot[item.name] ?? 0) + got;
        }
        const left = sdk.getState()!.groundItems.filter(isDrop);
        if (left.length) console.log('loot left:', left.map(g => g.name).join(', '));
        dropAt = null;
    }

    async function hunt() {
        fought = null;
        try { return await huntLoop(); } finally { await protect(false); }
    }

    let fought: { x: number; z: number } | null = null;   // the KBD sam last attacked, until it dies

    async function huntLoop() {
        let waited = 0;
        while (waited < 60) {   // respawn is 150 ticks (~90 s); 60 x 5 ticks is ~3 min
            if (me().isDead) return 'dead';
            if (me().hp < EAT_AT) {
                if (!h.has(FOOD_RE)) return 'no food';
                await bot.eatFood(FOOD_RE);
                continue;
            }
            if (dropAt) await loot();
            // Leave even mid-fight: waiting for the fight to end is how sam ran out of food last time.
            // ...unless the KBD is nearly dead: leaving at 55 hp threw away a whole trip's kill.
            const dying = fought && sdk.getNearbyNpcs().some(n => /^king black dragon$/i.test(n.name) && n.hp > 0 && n.hp <= 40);
            if (h.count(FOOD_RE) < LEAVE_FOOD && !(dying && h.has(FOOD_RE))) return 'food low';
            if (prayer().level < 10 && !h.has(POT_RE)) return 'no prayer';
            if (h.freeSlots() === 0 && !h.has(FOOD_RE)) return 'full';
            if (!inLair(me().worldX, me().worldZ)) return 'left the lair';
            await drinkIfLow();

            const kbd = sdk.getNearbyNpcs().find(n => /^king black dragon$/i.test(n.name) && n.hp !== 0);
            // It can die while sam is eating or drinking, outside the wait below: count it when it vanishes.
            if (!kbd && fought) {
                p.kills++;
                dropAt = { x: fought.x, z: fought.z };
                fought = null;
                await protect(false);
                await sdk.waitForCondition(st => st.groundItems.some(isDrop), 6_000).catch(() => {});
                await loot();
                save();
                console.log(`kill ${p.kills} (seen gone): hp ${me().hp}, food ${h.count(FOOD_RE)}, pots ${h.count(POT_RE)}, prayer ${prayer().level}, free ${h.freeSlots()}`);
                continue;
            }
            if (kbd) fought = { x: kbd.x, z: kbd.z };
            if (!kbd) {
                waited++;
                // Keep prayer off while waiting for the respawn.
                if (!me().combat.inCombat) await protect(false);
                await sdk.waitForTicks(5);
                continue;
            }
            waited = 0;
            await protect(true);
            await boost();
            const r = await bot.attack(kbd);
            if (!r.success) { console.log('attack failed:', r.message, '|', h.messages().slice(-2).join(' / ')); await sdk.waitForTicks(2); continue; }

            let tx = kbd.x, tz = kbd.z, dead = false, traced = 0;
            await sdk.waitForCondition(s => {
                if (Date.now() - traced > 6_000) {   // fight trace: where the food goes
                    traced = Date.now();
                    const c = s.nearbyNpcs.find(n => n.index === kbd.index);
                    console.log(`  fight: hp ${s.player.hp} | kbd ${c?.hp ?? '-'} at ${c ? Math.max(Math.abs(c.x - s.player.worldX), Math.abs(c.z - s.player.worldZ)) : '-'}t | protect ${sdk.isPrayerActive('protect_from_melee')} prayer ${sdk.getSkill('Prayer')!.level} | combat ${s.player.combat.inCombat} | ${h.messages().slice(-1)[0] ?? ''}`);
                }
                if (s.player.hp < EAT_AT || s.player.isDead) return true;
                if (sdk.getSkill('Prayer')!.level <= 20 && h.has(POT_RE)) return true;
                if (h.has(BOOSTS[2]!.re) && s.gameMessages.some(m => m.type === 0 && /poisoned/i.test(m.text) && m.tick > poisonSeen)) return true;
                const c = s.nearbyNpcs.find(n => n.index === kbd.index);
                if (c && c.hp !== 0) { tx = c.x; tz = c.z; return false; }
                dead = true;
                return true;
            }, 120_000).catch(() => {});
            if (!dead && fought) fought = { x: tx, z: tz };
            if (dead) {
                fought = null;
                await protect(false);
                p.kills++;
                dropAt = { x: tx, z: tz };
                await sdk.waitForCondition(st => st.groundItems.some(isDrop), 6_000).catch(() => {});
                await loot();
                save();
                console.log(`kill ${p.kills}: hp ${me().hp}, food ${h.count(FOOD_RE)}, pots ${h.count(POT_RE)}, prayer ${prayer().level}, free ${h.freeSlots()}`);
            }
        }
        return 'no kbd';
    }

    console.log('start:', report());
    for (let trip = 0; trip < TRIPS; trip++) {
        if (!inLair(me().worldX, me().worldZ)) {
            if (!inDungeon()) {
                await gearUp();
                if (!(await bank())) break;
                await recharge();
                await gearUp();
                console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '));
                if (!sdk.getEquipment().some(e => SHIELD.test(e.name))) { console.log('no anti-dragon shield worn: not going'); break; }
                if (!sdk.getEquipment().some(e => MELEE.test(e.name))) { console.log('no melee weapon worn: not going'); break; }
                if (h.count(FOOD_RE) < 8) { console.log('not enough food banked'); break; }
                if (BOOSTS[2]!.n > 0 && !h.has(BOOSTS[2]!.re)) { console.log('not enough food banked (no antipoison)'); break; }
                if (!(await walkRoute(ROUTE_OUT, 'out'))) { await h.scan('stuck on the way out'); break; }
            }
            if (!(await enterLair())) { console.log('stuck: could not enter the lair'); break; }
        }
        const why = await hunt();
        console.log(`trip ${trip} over: ${why} | ${report()}`);
        await boost();   // cure a last-minute poison before the walk out
        if (why === 'dead') {
            p.deaths++; save();
            await sdk.waitForCondition(s => !s.player.isDead, 30_000).catch(() => {});
            break;
        }
        if (!(await leaveLair())) { console.log('stuck: could not leave the lair'); break; }
        await walkRoute(ROUTE_BACK, 'back');
        p.trips++;
        await bank();
    }
    save();
    console.log('done:', report(), '| loot', JSON.stringify(p.loot));
}, { timeout: 180 * 60_000 });
