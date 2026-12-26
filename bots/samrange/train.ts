import { runScript } from '../../sdk/runner';

// Ranged training from level 1. Rapid style, picks its arrows back up after every kill.
// Chickens east of Lumbridge until Ranged 15, then the cows next door. With coins it restocks
// at Lowe's in Varrock (arrows 1-12gp, oak shortbow 100gp) before the arrows run out.
// Goal: Ranged 70 for the black d'hide sam brings back from Taverley.
//   MINUTES=60 bun --env-file=bots/samrange/bot.env bots/samrange/train.ts
const MINUTES = Number(process.env.MINUTES ?? 60);
const UNTIL = Number(process.env.UNTIL ?? 99);   // stop at this Ranged level
const RESTOCK_AT = Number(process.env.RESTOCK_AT ?? 40);

const CHICKENS = { x: 3233, z: 3295, npc: /^chicken$/i, r: 8 };
const COWS = { x: 3257, z: 3275, npc: /^cow$/i, r: 10 };
const LOWE = { x: 3232, z: 3423 };
const ARROWS = /^(bronze|iron|steel|mithril|adamant|rune) arrow$/i;
const BOWS = [/^oak shortbow$/i, /^shortbow$/i];

await runScript(async ({ bot, sdk }) => {
    const deadline = Date.now() + MINUTES * 60_000;
    const me = () => sdk.getState()!.player;
    const lvl = () => sdk.getSkill('Ranged')!.baseLevel;
    const count = (re: RegExp) => sdk.getInventory().filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);
    const worn = (re: RegExp) => sdk.getEquipment().filter(e => re.test(e.name)).reduce((n, e) => n + (e.count ?? 1), 0);
    const arrows = () => count(ARROWS) + worn(ARROWS);
    const coins = () => count(/^coins$/i);
    const startXp = sdk.getSkill('Ranged')!.experience;

    async function gear() {
        for (const b of BOWS) if (count(b)) { await bot.equipItem(b); break; }
        const a = sdk.getInventory().find(i => ARROWS.test(i.name));
        if (a) await bot.equipItem(a);
        const cs = sdk.getState()?.combatStyle;
        const rapid = cs?.styles.find(s => /rapid/i.test(s.name));
        if (rapid && cs?.currentStyle !== rapid.index) await sdk.sendSetCombatStyle(rapid.index);
    }

    async function restock() {
        if (coins() < 30) return false;
        const r = await bot.walkTo(LOWE.x, LOWE.z, 3);
        if (!r.success) { console.log('walk lowe:', r.message); return false; }
        if (!(await bot.openShop(/lowe/i)).success) { console.log('lowe shop would not open'); return false; }
        if (!BOWS.some(b => count(b) || worn(b)) && coins() >= 100)
            console.log('starter bow:', (await bot.buyFromShop(/^shortbow$/i, 1)).message);
        if (lvl() >= 5 && !count(/^oak shortbow$/i) && !worn(/^oak shortbow$/i) && coins() >= 300)
            console.log('bow:', (await bot.buyFromShop(/^oak shortbow$/i, 1)).message);
        // Best arrow the level allows, keeping a little for the next trip.
        const pick = lvl() >= 5 && coins() >= 1500 ? /^steel arrow$/i : coins() >= 400 ? /^iron arrow$/i : /^bronze arrow$/i;
        const price = /steel/.test(pick.source) ? 12 : /iron/.test(pick.source) ? 3 : 1;
        const n = Math.min(1000, Math.floor((coins() - 20) / price));
        if (n > 0) console.log('arrows:', (await bot.buyFromShop(pick, n)).message);
        await bot.closeShop();
        await gear();
        return true;
    }

    await bot.closeInterface();
    await gear();
    let kills = 0, misses = 0;
    while (Date.now() < deadline && misses < 40 && lvl() < UNTIL) {
        if (me().isDead) { console.log(`died near ${me().worldX},${me().worldZ}`); break; }
        if ((arrows() < RESTOCK_AT || !BOWS.some(b => count(b) || worn(b))) && coins() >= 30) { if (!(await restock())) misses++; continue; }
        if (arrows() === 0) { console.log('out of arrows and coins'); break; }
        // A plain shortbow can't fire steel arrows ("Your bow isn't powerful enough"): wear the oak one once bought.
        if (!worn(ARROWS) || (count(BOWS[0]) && !worn(BOWS[0]))) await gear();
        const spot = lvl() < 15 ? CHICKENS : COWS;
        if (Math.hypot(me().worldX - spot.x, me().worldZ - spot.z) > spot.r + 6) {
            // From Varrock the straight path crosses the aggressive dark wizards' circle (~3225,3370): go round by the east road.
            if (me().worldZ > 3345) for (const [x, z] of [[3283, 3425], [3290, 3340]]) await bot.walkTo(x, z, 4);
            const w = await bot.walkTo(spot.x, spot.z, 3);
            if (!w.success) { misses++; console.log('walk:', w.message); }
            continue;
        }
        const t = sdk.getNearbyNpcs().filter(n => spot.npc.test(n.name) && n.hp !== 0 && !n.inCombat && n.reachable !== false
            && Math.hypot(n.x - spot.x, n.z - spot.z) <= spot.r).sort((a, b) => a.distance - b.distance)[0];
        if (!t) { misses++; await sdk.waitForTicks(3); continue; }
        if (!(await bot.attack(t)).success) { misses++; await sdk.waitForTicks(1); continue; }
        misses = 0;
        let tx = t.x, tz = t.z;
        await sdk.waitForCondition(s => {
            const c = s.nearbyNpcs.find(n => n.index === t.index);
            if (c && c.hp !== 0) { tx = c.x; tz = c.z; return false; }
            return true;
        }, 45_000).catch(() => {});
        kills++;
        await sdk.waitForTicks(2);
        // Arrows land around the target; grab the piles closest first.
        for (let i = 0; i < 8; i++) {
            const g = sdk.getState()!.groundItems.filter(g => ARROWS.test(g.name) && g.distance <= 10)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!g || (await bot.pickupItem(g)).success === false) break;
        }
        if (sdk.getInventory().some(i => ARROWS.test(i.name))) await gear();
        if (kills % 20 === 0) console.log(`${kills} kills | Ranged ${lvl()} | arrows ${arrows()} | coins ${coins()}`);
    }
    console.log(`done: ${kills} kills, Ranged ${lvl()} (+${sdk.getSkill('Ranged')!.experience - startXp} xp), arrows ${arrows()}, coins ${coins()}`);
}, { timeout: (MINUTES + 10) * 60_000 });
