import { runScript } from '../../../sdk/runner';
import { helpers, type Pt } from '../../shared/lib';

// Potions for sam's King Black Dragon trips (prayer potions come from brew.ts).
//   super attack   = irit + eye of newt        (eye of newt + pestle from Jatix, Taverley)
//   super strength = kwuarm + limpwurt root    (limpwurt: hobgoblins west of Falador)
//   antipoison     = marrentill + unicorn horn dust (horns: unicorns south of Edgeville)
//   antifire       = lantadyme + dragon scale dust  (blue dragon scales: sam picks them up, GE at 1gp)
//   super defence  = cadantine + white berries      (berries: Wilderness (3214,3809)/(3218,3814), by red dragons)
// Each brew inventory is herb + vial + secondary, mixed straight away, so a banked
// "Unfinished potion" never has to be told apart from another kind.
//   bun --env-file=bots/test1/bot.env bots/test1/herb/kbd_pots.ts
//   STEP=shop|hobs|unicorns|berries|brew|all   MAX_MINUTES=90   LIMPWURT=49 HORNS=30 BERRIES=30
//   berries needs an anti-dragon shield (sam's spare); all skips it.
const STEP = process.env.STEP ?? 'all';
const MAX_MINUTES = Number(process.env.MAX_MINUTES ?? 90);
const LIMPWURT_WANT = Number(process.env.LIMPWURT ?? 49);
const HORNS_WANT = Number(process.env.HORNS ?? 30);
const BERRIES_WANT = Number(process.env.BERRIES ?? 30);

const FALADOR = { x: 2946, z: 3368 };
const EDGE = { x: 3094, z: 3492 };
const JATIX = { x: 2899, z: 3427 };
const FOUNTAIN = { x: 2949, z: 3381 };   // Falador, by the west bank; Jatix only sells empty vials
const HOBS = { x: 2905, z: 3295 };
const UNICORNS = { x: 3084, z: 3454 };
const BERRY_SPOT = { x: 3216, z: 3811 };   // between the two spawns, level 37 Wilderness

const FOOD = /^(shrimps|anchovies|trout|salmon|lobster|tuna|swordfish|shark)$/i;
const VIAL = /^vial of water$/i, UNF = /^unfinished potion$/i;
const NEWT = /^eye of newt$/i, LIMP = /^limpwurt root$/i, HORN = /^unicorn horn$/i, DUST = /^unicorn horn dust$/i;
const PESTLE = /^pestle and mortar$/i, EMPTY = /^vial$/i;
const WHITE = /^white berries$/i, SCALE = /^blue dragon scale$/i, SDUST = /^dragon scale dust$/i;
const SHIELD = /^(dragonfire|anti-dragon) shield$/i, PPOT = /^prayer potion\(\d\)$/i;
// ATTACK_POTS=1 (sam's Herblore phase) adds attack potions from guam first; each recipe waits for its level.
const RECIPES = [
    ...(process.env.ATTACK_POTS ? [{ name: 'attack potion', herb: /^guam leaf$/i, sec: NEWT, out: /^attack potion/i, lvl: 3 }] : []),
    { name: 'super attack', herb: /^irit leaf$/i, sec: NEWT, out: /^super attack/i, lvl: 45 },
    { name: 'super strength', herb: /^kwuarm$/i, sec: LIMP, out: /^super strength/i },
    { name: 'antipoison', herb: /^marrentill$/i, sec: DUST, out: /^antipoison/i },
    { name: 'antifire', herb: /^lantadyme$/i, sec: SDUST, out: /^antifire/i },
    { name: 'super defence', herb: /^cadantine$/i, sec: WHITE, out: /^super defence/i },
];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const deadline = Date.now() + MAX_MINUTES * 60_000;
    const me = () => sdk.getState()!.player;
    const hp = () => sdk.getSkill('Hitpoints')!.level, maxHp = () => sdk.getSkill('Hitpoints')!.baseLevel;
    const banked = (re: RegExp) => sdk.getBankItems().filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);

    async function openBank(at: Pt, keep: RegExp[] = []) {
        for (let i = 0; i < 3 && !(await h.walk(at, 'bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const it of [...sdk.getInventory()]) if (!keep.some(k => k.test(it.name))) await bot.depositItem(it, -1);
    }
    async function withdraw(re: RegExp, n: number) {
        const it = sdk.getBankItems().find(i => re.test(i.name));
        if (it && n > 0) await bot.withdrawItem(it, Math.min(n, it.count));
        return it ? Math.min(n, it.count) : 0;
    }

    // Same make-all handling as brew.ts.
    async function combine(a: RegExp, b: RegExp, product: RegExp) {
        let stalls = 0;
        while (h.has(a) && h.has(b) && stalls < 3) {
            const before = h.count(product);
            const x = sdk.findInventoryItem(a)!, y = sdk.findInventoryItem(b)!;
            await sdk.sendUseItemOnItem(x.slot, y.slot);
            await sdk.waitForCondition(s => s.dialog.isOpen || h.count(product) > before, 5_000).catch(() => {});
            const opts = sdk.getState()!.dialog.isOpen ? sdk.getState()!.dialog.options : [];
            const all = opts.find(o => /make all/i.test(o.text)) ?? opts.find(o => /make 10/i.test(o.text));
            if (all) await sdk.sendClickDialog(all.index);
            else if (opts.length) await bot.dismissBlockingUI();
            let last = h.count(product), still = 0;
            while (h.has(a) && h.has(b) && still < 4) {
                await sdk.waitForTicks(1);
                const now = h.count(product);
                if (now > last) { last = now; still = 0; } else still++;
                if (sdk.getState()!.dialog.isOpen && !all) await bot.dismissBlockingUI();
            }
            stalls = h.count(product) > before ? 0 : stalls + 1;
        }
        if (stalls >= 3) console.log(`combine stalled: ${h.messages().slice(-3).join(' | ')}`);
    }

    async function fill() {
        if (!h.has(EMPTY)) return;
        await h.walk(FOUNTAIN, 'fountain', 2);
        const f = (await sdk.scanNearbyLocs(8)).find(l => /fountain|well|sink|pump/i.test(l.name));
        if (!f) return h.scan('no fountain');
        for (let stalls = 0; h.has(EMPTY) && stalls < 3;) {
            const before = h.count(EMPTY);
            await bot.useItemOnLoc(EMPTY, f);
            await sdk.waitForCondition(() => h.count(EMPTY) < before, 6_000).catch(() => {});
            // Filling may repeat on its own; let it run.
            let last = h.count(EMPTY), still = 0;
            while (last > 0 && still < 3) { await sdk.waitForTicks(1); const n = h.count(EMPTY); if (n < last) { last = n; still = 0; } else still++; }
            stalls = h.count(EMPTY) < before ? 0 : stalls + 1;
        }
        console.log(`fill: ${h.count(VIAL)} vials of water, ${h.count(EMPTY)} empty`);
    }

    async function shop() {
        await openBank(FALADOR);
        const newts = Math.max(0, banked(/^irit leaf$/i) + (process.env.ATTACK_POTS ? banked(/^guam leaf$/i) : 0) - banked(NEWT));
        const vials = Math.max(0, LIMPWURT_WANT + HORNS_WANT + banked(/^ranarr weed$/i) - banked(VIAL));
        const pestle = banked(PESTLE) ? 0 : 1;
        if (!newts && !vials && !pestle) { await bot.closeBank(); return console.log('shop: nothing to buy'); }
        await withdraw(/^coins$/i, (newts + vials) * 5 + 50);
        await bot.closeBank();
        // Neither eye of newt nor vials stack: one inventory per bank run.
        const left = new Map([[NEWT, newts], [EMPTY, vials]]);
        const more = () => [...left.values()].some(n => n > 0);
        for (let run = 0; run < 10 && (run === 0 || more()); run++) {
            await h.walk(JATIX, 'jatix');
            if (!(await bot.openShop(/jatix/i)).success) throw new Error(`jatix shop won't open at ${h.pos()}`);
            if (pestle && !h.has(PESTLE)) console.log(`pestle: ${(await bot.buyFromShop(PESTLE, 1)).message}`);
            for (const [re, n] of left) {
                if (!n || !h.freeSlots()) continue;
                const before = h.count(re);
                console.log(`buy: ${(await bot.buyFromShop(re, Math.min(n, h.freeSlots()))).message}`);
                left.set(re, n - (h.count(re) - before));
            }
            await bot.closeShop();
            await fill();
            await openBank(FALADOR, [/^coins$/i]);
            await bot.closeBank();
        }
        await openBank(FALADOR);
        console.log(`shop: newt ${banked(NEWT)}, vials ${banked(VIAL)}, pestle ${banked(PESTLE)}`);
        await bot.closeBank();
    }

    // Kills `npc` around `spot` and banks the `loot` until `want` are banked (bank + inventory).
    async function hunt(label: string, npc: RegExp, spot: Pt, loot: RegExp, want: number, bankAt: Pt) {
        await openBank(bankAt);
        let have = banked(loot), kills = 0, misses = 0;
        await withdraw(FOOD, 6);
        await bot.closeBank();
        console.log(`${label}: ${have}/${want} banked`);
        while (have + h.count(loot) < want && Date.now() < deadline && misses < 60) {
            if (me().isDead) throw new Error('died');
            if (hp() < maxHp() * 0.5 && h.has(FOOD)) { await bot.eatFood(FOOD); continue; }
            // Without food in the bank, keep fighting (these hit for little) and only stop to regen when very low.
            if (hp() < maxHp() * 0.25 && !h.has(FOOD)) {
                console.log(`${label}: hp ${hp()}, no food; resting`);
                await sdk.waitForCondition(() => hp() >= maxHp() * 0.6, 30 * 60_000).catch(() => {});
                continue;
            }
            if (h.freeSlots() === 0) {
                await openBank(bankAt); have = banked(loot); await withdraw(FOOD, 6); await bot.closeBank();
                console.log(`${label}: ${have}/${want} banked, ${kills} kills`);
                continue;
            }
            if (Math.hypot(me().worldX - spot.x, me().worldZ - spot.z) > 15) { await h.walk(spot, label); continue; }
            const g = sdk.getState()!.groundItems.filter(g => loot.test(g.name) && g.distance <= 8).sort((a, b) => a.distance - b.distance)[0];
            if (g) { await bot.pickupItem(g); continue; }
            const t = sdk.getNearbyNpcs().filter(n => npc.test(n.name) && n.hp !== 0 && n.reachable !== false
                && Math.hypot(n.x - spot.x, n.z - spot.z) <= 18).sort((a, b) => a.distance - b.distance)[0];
            if (!t) { misses++; await sdk.waitForTicks(3); continue; }
            if (!(await bot.attack(t)).success) { misses++; await sdk.waitForTicks(1); continue; }
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === t.index && n.hp !== 0) || (s.player.hp < maxHp() * 0.5 && h.has(FOOD)) || s.player.hp < maxHp() * 0.25, 40_000).catch(() => {});
            if (!sdk.getNearbyNpcs().some(n => n.index === t.index && n.hp !== 0)) { kills++; misses = 0; await sdk.waitForTicks(2); }
        }
        await openBank(bankAt);
        console.log(`${label} done: ${banked(loot)}/${want} banked, ${kills} kills${misses >= 60 ? ' (ran out of targets)' : ''}`);
        await bot.closeBank();
    }

    async function grind() {
        for (const [raw, dust] of [[HORN, DUST], [SCALE, SDUST]]) {
            for (;;) {
                await openBank(FALADOR);
                if (!banked(raw) || !banked(PESTLE)) break;
                await withdraw(PESTLE, 1); await withdraw(raw, 27);
                await bot.closeBank();
                await combine(PESTLE, raw, dust);
            }
            console.log(`grind: ${banked(dust)} ${dust.source}`);
        }
        await bot.closeBank();
    }

    // White berries: two ground spawns next to the red dragons. Shield on, Protect from Melee while there,
    // back to Edgeville when the pack fills, hp gets low with no food, or there are enough.
    async function berries() {
        const prot = async (on: boolean) => {
            for (let i = 0; i < 4 && sdk.isPrayerActive('protect_from_melee') !== on && (!on || sdk.getSkill('Prayer')!.level > 0); i++) {
                await sdk.sendTogglePrayer('protect_from_melee'); await sdk.waitForTicks(1);
            }
        };
        const worn = () => sdk.getEquipment().some(e => SHIELD.test(e.name));
        let picked = 0;
        for (let run = 0; run < 10 && Date.now() < deadline; run++) {
            await openBank(EDGE, [SHIELD]);
            const have = banked(WHITE);
            console.log(`berries: ${have}/${BERRIES_WANT} banked, ${picked} picked`);
            if (have >= BERRIES_WANT) break;
            if (!worn() && !h.has(SHIELD)) await withdraw(SHIELD, 1);
            await withdraw(FOOD, 10); await withdraw(PPOT, 4);
            await bot.closeBank();
            if (h.has(SHIELD) && !worn()) await bot.equipItem(SHIELD);
            if (!worn()) { console.log('berries: no anti-dragon shield, not going'); return; }
            for (let i = 0; i < 6 && !(await h.walk(BERRY_SPOT, 'berries', 2)); i++);
            await prot(true);
            const t0 = Date.now();
            while (Date.now() < deadline && h.freeSlots() > 0 && have + h.count(WHITE) < BERRIES_WANT) {
                if (me().isDead) throw new Error('died');
                if (hp() < maxHp() * 0.5 && h.has(FOOD)) { await bot.eatFood(FOOD); continue; }
                if (hp() < maxHp() * 0.4) { console.log(`berries: hp ${hp()}, no food`); break; }
                if (sdk.getSkill('Prayer')!.level < 10 && h.has(PPOT)) { await bot.eatFood(PPOT); await prot(true); continue; }
                const g = sdk.getState()!.groundItems.filter(g => WHITE.test(g.name) && g.distance <= 10).sort((a, b) => a.distance - b.distance)[0];
                if (g) {
                    const before = h.count(WHITE);
                    await bot.pickupItem(g);
                    if (h.count(WHITE) > before) { picked++; console.log(`berry ${picked} after ${Math.round((Date.now() - t0) / 1000)}s`); }
                    continue;
                }
                if (Math.hypot(me().worldX - BERRY_SPOT.x, me().worldZ - BERRY_SPOT.z) > 4) await bot.walkTo(BERRY_SPOT.x, BERRY_SPOT.z, 2);
                await sdk.waitForTicks(3);
            }
            await prot(false);
        }
        await openBank(EDGE);
        console.log(`berries done: ${banked(WHITE)} banked, ${picked} picked`);
        await bot.closeBank();
    }

    async function brew() {
        for (;;) {
            await openBank(FALADOR);
            if (!banked(EMPTY)) break;
            await withdraw(EMPTY, 28);
            await bot.closeBank();
            await fill();
        }
        await grind();
        for (const r of RECIPES) {
            if ('lvl' in r && sdk.getSkill('Herblore')!.baseLevel < (r.lvl as number)) { console.log(`${r.name}: needs Herblore ${r.lvl}`); continue; }
            for (;;) {
                await openBank(FALADOR);
                const n = Math.min(banked(r.herb), banked(r.sec), banked(VIAL), 9);
                if (!n) { console.log(`${r.name}: ${banked(r.out)} banked (herb ${banked(r.herb)}, sec ${banked(r.sec)}, vials ${banked(VIAL)})`); break; }
                await withdraw(r.herb, n); await withdraw(VIAL, n); await withdraw(r.sec, n);
                await bot.closeBank();
                await combine(r.herb, VIAL, UNF);
                await combine(r.sec, UNF, r.out);
            }
        }
        await bot.closeBank();
    }

    await bot.closeInterface();
    if (STEP === 'shop' || STEP === 'all') await shop();
    if (STEP === 'hobs' || STEP === 'all') await hunt('hobs', /^hobgoblin$/i, HOBS, LIMP, LIMPWURT_WANT, FALADOR);
    if (STEP === 'unicorns' || STEP === 'all') await hunt('unicorns', /^unicorn$/i, UNICORNS, HORN, HORNS_WANT, EDGE);
    if (STEP === 'berries') await berries();
    if (STEP === 'brew' || STEP === 'all') await brew();
    console.log(`DONE | Herblore ${sdk.getSkill('Herblore')?.baseLevel}`);
}, { timeout: (MAX_MINUTES + 20) * 60_000 });
