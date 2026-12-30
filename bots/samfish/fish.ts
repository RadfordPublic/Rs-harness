import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';
import { questing } from '../shared/quest';

// samfish: the fleet's cook. Everything happens in Catherby (Harry's shop, beach spots, range, bank).
//   STEP=go     walk to Catherby from anywhere on the mainland (Falador -> Taverley -> White Wolf Mountain)
//   STEP=run    fish -> cook -> bank, picking the best fish for the current level, until TARGET sharks are banked
//               (default). Net (shrimp/anchovies) < 35, harpoon tuna/swordfish < 76, then sharks.
//   STEP=status open the bank and print what's there
// Env: TARGET (cooked sharks to have in the bank, default 200), TRIPS (max trips this run, default 1000).
// Writes bots/samfish/progress.json after each trip.
const STEP = process.env.STEP ?? 'run';
const TARGET = Number(process.env.TARGET ?? 200);
const TRIPS = Number(process.env.TRIPS ?? 1000);

const HARRY = { x: 2834, z: 3444 };
const NET_SPOTS = { x: 2837, z: 3433 };        // Net/Bait (2836, 3431), (2838, 3431)
const HARPOON_SPOTS = { x: 2848, z: 3428 };    // Cage/Harpoon (2844, 3429), (2853, 3423); Net/Harpoon nearby
const RANGE = { x: 2817, z: 3443 };            // range at (2817, 3444)
const BANK = { x: 2809, z: 3441 };
const ROUTE = [{ x: 3105, z: 3250 }, { x: 3007, z: 3330 }, { x: 2965, z: 3390 }, { x: 2936, z: 3450 }, { x: 2880, z: 3460 },
    { x: 2860, z: 3490 }, { x: 2840, z: 3470 }, HARRY];
const TOOLS = /^(small fishing net|harpoon|lobster pot|coins)$/i;
const RAW = /^raw /i;
const COOKED = /^(shrimps|anchovies|sardine|herring|lobster|tuna|swordfish|shark|bass|cod|mackerel)$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1;
    const near = (p: { x: number; z: number }, d = 25) => { const me = sdk.getState()!.player; return Math.abs(me.worldX - p.x) <= d && Math.abs(me.worldZ - p.z) <= d; };
    const status = () => `Fishing ${lvl('Fishing')} Cooking ${lvl('Cooking')}`;
    let banked: Record<string, number> = {};

    async function walk(p: { x: number; z: number }, label: string, tol = 3) {
        for (let i = 0; i < 5; i++) if (await h.walk(p, label, tol)) return true;
        throw new Error(`stuck walking to ${label} from ${h.pos()}`);
    }

    async function go() {
        if (sdk.getState()!.player.worldZ < 3260 && near({ x: 2850, z: 3130 }, 135)) await questing(bot, sdk).tele('camelot');   // left on Karamja by a quest: no way off on foot
        // Skip legs already behind us: start from the waypoint nearest to where we stand.
        const me = sdk.getState()!.player;
        const d = (p: { x: number; z: number }) => Math.hypot(p.x - me.worldX, p.z - me.worldZ);
        const start = ROUTE.reduce((best, p, i) => d(p) < d(ROUTE[best]) ? i : best, 0);
        for (const p of ROUTE.slice(start)) await walk(p, `${p.x},${p.z}`);
    }

    // Fish with `op` at spots offering every option in `need`, until the inventory is full.
    async function fishAt(where: { x: number; z: number }, op: RegExp, need: RegExp[], avoid: RegExp[] = []) {
        if (!near(where, 8)) await walk(where, 'fishing spots');
        let idle = 0;
        const skip = new Map<number, number>();   // Catherby has a spot you can't stand next to
        while (h.freeSlots() > 0 && idle < 20) {
            await bot.dismissBlockingUI();
            const spot = sdk.getNearbyNpcs().filter(n => /fishing spot/i.test(n.name) && n.reachable !== false
                && (skip.get(n.index) ?? 0) < Date.now()
                && need.every(r => n.optionsWithIndex.some(o => r.test(o.text)))
                && !avoid.some(r => n.optionsWithIndex.some(o => r.test(o.text))))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!spot) { idle++; if (idle % 5 === 0) await walk(where, 'fishing spots'); await sdk.waitForTicks(5); continue; }
            const opt = spot.optionsWithIndex.find(o => op.test(o.text))!;
            if (spot.distance > 2) await bot.walkTo(spot.x, spot.z, 1);
            const xp0 = sdk.getSkill('Fishing')?.experience ?? 0, n0 = sdk.getInventory().length;
            const seen = sdk.getState()!.gameMessages.at(-1);
            await sdk.sendInteractNpc(spot.index, opt.opIndex);
            const progress = (s: any) => s.inventory.length !== n0 || (s.skills.find((k: any) => k.name === 'Fishing')?.experience ?? 0) !== xp0;
            const attempting = (s: any) => { const m = s.gameMessages; return m.slice(m.lastIndexOf(seen) + 1).some((x: any) => /you attempt to catch|you start/i.test(x.text)); };
            const moved = await sdk.waitForCondition(s => progress(s) || attempting(s), 10_000).then(() => true, () => false);
            // One catch per click on this server (or the spot moves); allow a slow catch, then click again.
            if (moved && !progress(sdk.getState()!)) await sdk.waitForCondition(progress, 60_000).catch(() => {});
            if (!moved) {
                skip.set(spot.index, Date.now() + 60_000);
                console.log(`  spot ${spot.x},${spot.z} gave nothing; ${sdk.getState()!.gameMessages.slice(-2).map(m => m.text).join(' / ')}`);
            }
            idle = moved ? 0 : idle + 1;
        }
    }

    async function cook() {
        if (!h.has(RAW)) return;
        await walk(RANGE, 'range', 2);
        const range = (await sdk.scanNearbyLocs(6)).find(l => /^range$/i.test(l.name));
        if (!range) { await h.scan('no range'); return; }
        for (let i = 0; i < 60 && h.has(RAW); i++) {
            const n = h.count(RAW);
            await bot.useItemOnLoc(RAW, range);
            await sdk.waitForTicks(2);
            const d = sdk.getState()!.dialog;
            if (d.isOpen && d.options.length > 1) await sdk.sendClickDialog((d.options.find(o => /all/i.test(o.text)) ?? d.options.find(o => /x/i.test(o.text)) ?? d.options[0]).index);
            // "Cook all" keeps going on its own: wait while the raw count keeps dropping.
            await sdk.waitForCondition(() => h.count(RAW) < n, 8_000).catch(() => {});
            let last = h.count(RAW);
            while (last > 0 && await sdk.waitForCondition(() => h.count(RAW) < last, 6_000).then(() => true, () => false)) last = h.count(RAW);
        }
        for (const it of sdk.getInventory().filter(i => /^burnt/i.test(i.name))) { await sdk.sendDropItem(it.slot); await sdk.waitForTicks(1); }
    }

    async function bank() {
        await walk(BANK, 'bank', 2);
        if (!(await bot.openBank()).success) { console.log('openBank failed'); return; }
        for (const n of [...new Set(sdk.getInventory().filter(i => !TOOLS.test(i.name)).map(i => i.name))])
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        banked = Object.fromEntries(sdk.getBankItems().filter(b => COOKED.test(b.name)).map(b => [b.name, b.count]));
        await bot.closeBank();
    }

    // Buy a small net and a harpoon from Harry; if broke, sell raw catch to him first.
    async function getTools() {
        if (h.has(/^harpoon$/i) && h.has(/^small fishing net$/i)) return;
        // Tools can end up banked (a deposit-all elsewhere): take them back before buying new ones.
        await walk(BANK, 'bank', 2);
        if ((await bot.openBank()).success) {
            for (const re of [/^harpoon$/i, /^small fishing net$/i]) {
                const b = sdk.getBankItems().find(i => re.test(i.name));
                if (b && !h.has(re)) await bot.withdrawItem(b.slot, 1);
            }
            await bot.closeBank();
        }
        if (h.has(/^harpoon$/i) && h.has(/^small fishing net$/i)) return;
        await walk(HARRY, 'harry', 2);
        if (!(await bot.openShop(/harry/i)).success) return console.log('openShop failed');
        for (const it of [...new Set(sdk.getInventory().filter(i => RAW.test(i.name)).map(i => i.name))])
            if (h.count(/^coins$/i) < 30) await bot.sellToShop(new RegExp(`^${it}$`, 'i'), 10).catch(() => {});
        if (!h.has(/^small fishing net$/i)) console.log('net:', (await bot.buyFromShop(/^small fishing net$/i, 1)).success);
        if (!h.has(/^harpoon$/i)) console.log('harpoon:', (await bot.buyFromShop(/^harpoon$/i, 1)).success);
        console.log(`coins ${h.count(/^coins$/i)}`);
        await bot.closeShop();
    }

    async function run() {
        if (!near(HARRY, 40)) await go();
        await getTools();
        for (let trip = 0; trip < TRIPS; trip++) {
            const f = lvl('Fishing');
            const t0 = Date.now();
            let kind: string;
            if (f < 35 || !h.has(/^harpoon$/i)) { kind = 'net'; await fishAt(NET_SPOTS, /^net$/i, [/^net$/i, /^bait$/i]); }
            else if (f < 76) { kind = 'tuna/swordfish'; await fishAt(HARPOON_SPOTS, /^harpoon$/i, [/^cage$/i, /^harpoon$/i]); }
            else { kind = 'shark'; await fishAt(HARPOON_SPOTS, /^harpoon$/i, [/^net$/i, /^harpoon$/i], [/^bait$/i]); }
            if (!h.has(/^harpoon$/i) && f >= 5) await getTools();
            await cook();
            await bank();
            const sharks = banked['Shark'] ?? 0;
            const line = `trip ${trip} ${kind} ${Math.round((Date.now() - t0) / 1000)}s | ${status()} | bank: ${Object.entries(banked).map(([k, v]) => `${k} ${v}`).join(', ')}`;
            console.log(line);
            await Bun.write('bots/samfish/progress.json', JSON.stringify({ at: new Date().toISOString(), trip, fishing: f, cooking: lvl('Cooking'), banked }, null, 1));
            if (sharks >= TARGET) { console.log(`TARGET reached: ${sharks} sharks banked`); await Bun.write('bots/samfish/DONE', String(sharks)); break; }
            if (h.freeSlots() < 20) { console.log('inventory clogged, stopping:', sdk.getInventory().map(i => i.name).join(', ')); break; }
        }
    }

    if (STEP === 'go') await go();
    else if (STEP === 'status') { await bank(); console.log(status(), banked); }
    else await run();
}, { timeout: 24 * 60 * 60_000 });
