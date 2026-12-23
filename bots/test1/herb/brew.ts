import { runScript } from '../../../sdk/runner';
import { helpers } from '../../shared/lib';

// Prayer potions for sam (Herblore 38): ranarr weed + vial of water -> ranarr potion (unf),
// then unf + snape grass -> prayer potion(3). Works out of Falador west bank: snape grass only
// grows at 3 spawns west of the Crafting Guild (30-tick respawn), ~75 tiles south.
//   bun --env-file=bots/test1/bot.env bots/test1/herb/brew.ts
//   STEP=unf|grass|mix|all (default all)   MAX_MINUTES=60
const STEP = process.env.STEP ?? 'all';
const MAX_MINUTES = Number(process.env.MAX_MINUTES ?? 60);

const BANK = { x: 2946, z: 3368 };   // Falador west
const LADDER_BOTTOM = { x: 3096, z: 9867 };   // Edgeville Dungeon ladder up to the trapdoor
const SNAPE = [{ x: 2906, z: 3297 }, { x: 2907, z: 3295 }, { x: 2917, z: 3274 }];
const RANARR = /^ranarr weed$/i, VIAL = /^vial of water$/i, UNF = /^unfinished potion$/i;   // every unf potion shares this name; only ranarr ones are made here
const GRASS = /^snape grass$/i, PRAYER = /^prayer potion/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const deadline = Date.now() + MAX_MINUTES * 60_000;
    const banked = (re: RegExp) => sdk.getBankItems().filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);
    const totals: Record<string, number> = {};

    // The herb loop can leave test1 in Edgeville Dungeon, where there's no path to the surface bank.
    async function surface() {
        for (let i = 0; i < 3 && sdk.getState()!.player.worldZ > 9000; i++) {
            for (let j = 0; j < 4 && !(await h.walk(LADDER_BOTTOM, 'dungeon ladder', 2)); j++);
            await h.climb('up', /ladder/i);
        }
        if (sdk.getState()!.player.worldZ > 9000) throw new Error(`still underground at ${h.pos()}`);
    }

    async function openBank() {
        await surface();
        await h.walk(BANK, 'falador west bank');
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        for (const [k, re] of [['ranarr', RANARR], ['vial', VIAL], ['unf', UNF], ['grass', GRASS], ['prayer', PRAYER]] as const) totals[k] = banked(re);
        console.log(`bank: ${JSON.stringify(totals)}`);
    }
    async function withdraw(re: RegExp, n: number) {
        const it = sdk.getBankItems().find(i => re.test(i.name));
        if (it && n > 0) await bot.withdrawItem(it, Math.min(n, it.count));
    }

    // Uses a on b until one runs out. Herblore may make one per use or open a make-x dialog.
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
            // Wait while the batch keeps going.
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

    async function unf() {
        for (;;) {
            await openBank();
            if (!totals.ranarr || !totals.vial) return console.log('unf: out of ranarr or vials');
            await withdraw(RANARR, 14); await withdraw(VIAL, 14);
            await bot.closeBank();
            await combine(RANARR, VIAL, UNF);
            console.log(`unf: ${h.count(UNF)} made`);
        }
    }

    // Picks snape grass until the bank + inventory covers every unf potion (or the inventory is full).
    async function grass() {
        await openBank();
        const want = totals.unf + totals.ranarr - totals.grass;
        await bot.closeBank();
        if (want <= 0) return console.log('grass: enough banked');
        console.log(`grass: want ${want}`);
        let i = 0;
        while (h.count(GRASS) < want && h.freeSlots() > 0 && Date.now() < deadline) {
            const spot = SNAPE[i++ % SNAPE.length]!;
            await h.walk(spot, 'snape spawn', 2);
            const g = sdk.findGroundItem(GRASS);
            if (g && Math.hypot(g.x - spot.x, g.z - spot.z) <= 3) {
                const r = await bot.pickupItem(g);
                if (!r.success) console.log(`pickup: ${r.message}`);
            }
            // Full lap with nothing up: wait out the respawn at the next spot.
            if (i % SNAPE.length === 0) console.log(`grass: ${h.count(GRASS)}/${want}`);
        }
        await openBank();
    }

    async function mix() {
        for (;;) {
            await openBank();
            const n = Math.min(totals.unf, totals.grass, 14);
            if (!n) return console.log(`mix: done (unf ${totals.unf}, grass ${totals.grass}, prayer ${totals.prayer})`);
            await withdraw(UNF, n); await withdraw(GRASS, n);
            await bot.closeBank();
            await combine(GRASS, UNF, PRAYER);
            console.log(`mix: ${h.count(PRAYER)} prayer potions | Herblore ${sdk.getSkill('Herblore')?.baseLevel}`);
        }
    }

    if (STEP === 'unf' || STEP === 'all') await unf();
    if (STEP === 'grass') await grass();
    if (STEP === 'mix') await mix();
    // One inventory of grass per lap, mixed straight away.
    while (STEP === 'all' && Date.now() < deadline) {
        await grass(); await mix();
        if (!totals.unf) break;
    }
    await openBank();
    await bot.closeBank();
    console.log(`DONE ${JSON.stringify(totals)}`);
}, { timeout: (MAX_MINUTES + 20) * 60_000 });
