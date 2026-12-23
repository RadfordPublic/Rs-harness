import { appendFileSync, existsSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// test1 the armourer: Smithing from 1 on ore it mines itself, then rune armour for sam.
// Al Kharid loop: mine (Al Kharid mine) -> furnace (next to the bank) -> bank.
//   STEP=bank                      deposit everything but the pickaxe/hammer
//   STEP=hammer                    buy a hammer at the Al Kharid general store
//   STEP=mine ORES=copper:12,tin:12  mine those counts at Al Kharid mine
//   STEP=smelt BAR=iron            smelt everything that makes BAR at the Al Kharid furnace
//   STEP=iron [BARS=n] [LEVEL=n]   loop: mine 28 iron -> smelt -> bank, until LEVEL (default 85)
//   STEP=scan                      list rocks near the mine
//   STEP=anvil [PRODUCT=iron platebody] [SELL=1]  Varrock west anvil: smith all banked bars of that metal, sell to Horvik
//   The iron loop also does an anvil run whenever the bank holds ANVIL_AT (default 50) iron bars.
// STOP file (bots/test1/STOP) ends the iron loop after the current bank visit.
const STEP = process.env.STEP ?? 'scan';
const LEVEL = Number(process.env.LEVEL ?? 85);
const STOP_FILE = join(import.meta.dir, 'STOP');

const BANK = { x: 3269, z: 3167 };
const FURNACE = { x: 3274, z: 3186 };
const STORE = { x: 3315, z: 3180 };
const MINE = { x: 3299, z: 3305 };
const VARROCK_BANK = { x: 3185, z: 3436 };
const ANVIL = { x: 3189, z: 3424 };
const HORVIK = { x: 3229, z: 3437 };
const PRODUCT = process.env.PRODUCT ?? 'iron platebody';
const ANVIL_AT = Number(process.env.ANVIL_AT ?? 50);

// Smelting interface "Smelt X" components (interface.pack smelting:com_12/16/20/24/40).
const SMELT_X: Record<string, number> = { bronze: 2414, iron: 3988, silver: 3992, steel: 3996, runite: 7447 };
const BAR_ORES: Record<string, RegExp> = {
    bronze: /^(copper|tin) ore$/i, iron: /^(iron|silver) ore$/i, silver: /^silver ore$/i, steel: /^(iron ore|coal)$/i, runite: /^(runite ore|coal)$/i,
};
const ROCK_NAME: Record<string, RegExp> = {
    copper: /copper/i, tin: /tin/i, iron: /iron/i, silver: /silver/i, coal: /coal/i, gold: /gold/i, mithril: /mithril/i, adamantite: /adamant/i,
};

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const smithing = () => sdk.getSkill('Smithing')?.baseLevel ?? 1;
    const KEEP = /pickaxe|^hammer$|^coins$/i;
    const started = Date.now();
    const mins = () => ((Date.now() - started) / 60_000).toFixed(1);

    let bankedBars = new Map<string, number>();
    async function bank(withdraw: [RegExp, number][] = [], at = BANK) {
        await h.walk(at, at === BANK ? 'al kharid bank' : 'varrock west bank');
        const o = await bot.openBank();
        if (!o.success) { console.log('openBank failed:', o.message); return false; }
        // Sam needs a diamond for the Zanaris Door men: flag every uncut diamond banked (bots/test1/DIAMOND).
        const gems = sdk.getInventory().filter(i => /^uncut diamond$/i.test(i.name)).reduce((n, i) => n + i.count, 0);
        if (gems) { console.log(`GEM: banking ${gems} uncut diamond`); appendFileSync(join(import.meta.dir, 'DIAMOND'), `${new Date().toISOString()} ${gems}
`); }
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))]) {
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        }
        for (const [re, n] of withdraw) {
            const it = sdk.getBankItems().find(i => re.test(i.name));
            if (it) await bot.withdrawItem(it, n);
        }
        bankedBars = new Map(sdk.getBankItems().filter(i => / bar$/i.test(i.name)).map(i => [i.name.toLowerCase(), i.count]));
        const bars = sdk.getBankItems().filter(i => / bar$/i.test(i.name)).map(i => `${i.name} x${i.count}`).join(', ');
        console.log(`BANK: ${bars || 'no bars'} | Smithing ${smithing()} | ${mins()} min`);
        await bot.closeBank();
        return true;
    }

    async function mine(plan: [string, number][]) {
        if (Math.abs(sdk.getState()!.player.worldZ - MINE.z) > 25) await h.walk(MINE, 'al kharid mine', 4);
        const skip = new Map<string, number>();
        for (const [ore, n] of plan) {
            const item = ore === 'coal' ? /^coal$/i : new RegExp(`^${ore} ore$`, 'i');
            let fails = 0;
            while (h.count(item) < n && h.freeSlots() > 0 && fails < 25) {
                const rocks = (await sdk.scanNearbyLocs(25)).filter(l => ROCK_NAME[ore].test(l.name)
                    && l.optionsWithIndex.some(o => /^mine$/i.test(o.text)) && l.reachable !== false
                    && (skip.get(`${l.x},${l.z}`) ?? 0) < Date.now()).sort((a, b) => a.distance - b.distance);
                if (!rocks.length) { fails++; await sdk.waitForTicks(3); continue; }
                const before = h.count(item);
                await bot.interactLoc(rocks[0], /^mine$/i);
                const ok = await sdk.waitForCondition(() => h.count(item) > before || !!sdk.getState()?.dialog.isOpen, 30_000).then(() => true, () => false);
                await bot.dismissBlockingUI();
                if (h.count(item) > before) { fails = 0; continue; }
                // Depleted by the time we got there, or unreachable: skip it for a while.
                fails++; skip.set(`${rocks[0].x},${rocks[0].z}`, Date.now() + (ok ? 5_000 : 20_000));
            }
            console.log(`  ${ore}: ${h.count(item)}/${n}`);
        }
    }

    async function smelt(bar: string) {
        await h.walk(FURNACE, 'furnace', 2);
        const ores = BAR_ORES[bar];
        for (let attempt = 0; attempt < 12 && h.has(ores); attempt++) {
            const furnace = sdk.findNearbyLoc(/furnace/i, { withOption: /smelt/i });
            if (!furnace) { await h.scan('no furnace', 6); return; }
            // The Smelt-X interface did nothing here; use the ore on the furnace, one bar per use (proven in sam's nails.ts).

            for (let i = 0; i < 40 && h.has(ores); i++) {
                const ore = sdk.getInventory().find(it => (bar === 'bronze' ? /^copper ore$/i : bar === 'runite' ? /^runite ore$/i : /^(iron|silver) ore$/i).test(it.name));
                if (!ore) break;
                const before = h.count(ores);
                await sdk.sendUseItemOnLoc(ore.slot, furnace.x, furnace.z, furnace.id);
                await sdk.waitForTicks(2);
                if (sdk.getState()?.dialog.isOpen) await sdk.clickDialogByText(new RegExp(bar, 'i')).catch(() => sdk.sendClickDialog(0));
                await sdk.waitForCondition(() => h.count(ores) < before, 8_000).catch(() => {});
                await bot.dismissBlockingUI();
            }
            if (!sdk.getInventory().some(it => (bar === 'bronze' ? /^copper ore$/i : /^(iron|silver|runite) ore$/i).test(it.name))) break;
        }
        console.log(`smelted: ${sdk.getInventory().filter(i => / bar$/i.test(i.name)).map(i => i.name).join(',').slice(0, 80)} | ${h.count(/ bar$/i)} bars, ${h.count(ores)} ore left | Smithing ${smithing()}`);
    }

    // Varrock west: bank -> anvil -> Horvik, 5 bars per platebody, until the bank runs out of bars.
    async function anvil(product = PRODUCT) {
        const metal = product.split(' ')[0].toLowerCase();
        const barName = `${metal === 'rune' ? 'runite' : metal === 'adamant' ? 'adamantite' : metal} bar`;
        const per = /platebody/i.test(product) ? 5 : /platelegs|plateskirt|kiteshield|2h/i.test(product) ? 3 : /chainbody|full helm|sq shield|battleaxe|warhammer/i.test(product) ? 3 : /longsword|scimitar|med helm/i.test(product) ? 2 : 1;
        if (!h.has(/^hammer$/i)) { console.log('anvil: no hammer'); return; }
        if (sdk.getState()!.player.worldX >= 3268 && !(await h.tollGate('west'))) return;
        let made = 0;
        while (true) {
            if (!(await bank([], VARROCK_BANK))) return;
            const have = bankedBars.get(barName) ?? 0;
            if (have < per) { console.log(`anvil: ${have} ${barName} left`); break; }
            const n = Math.min(have, Math.floor(h.freeSlots() / per) * per);
            await bot.openBank();
            const it = sdk.getBankItems().find(i => i.name.toLowerCase() === barName);
            if (it) await bot.withdrawItem(it, n);
            await bot.closeBank();
            await h.walk(ANVIL, 'varrock anvil', 2);
            let fails = 0;
            while (h.count(new RegExp(`^${barName}$`, 'i')) >= per && fails < 4) {
                // The interface often won't reopen while the last smith animation is still playing: wait and retry.
                const r = await bot.smithAtAnvil(product);
                if (!r.success) { fails++; console.log(`smith failed: ${r.message}`); await bot.dismissBlockingUI(); await sdk.waitForTicks(3); continue; }
                fails = 0; made++;
            }
            console.log(`ANVIL: ${made} ${product} | Smithing ${smithing()} | ${mins()} min`);
            if (process.env.SELL !== '0' && h.has(new RegExp(`^${product}$`, 'i'))) {
                await h.walk(HORVIK, 'horvik', 3);
                if ((await bot.openShop(/horvik/i)).success) {
                    const r = await bot.sellToShop(new RegExp(`^${product}$`, 'i'), 'all');
                    console.log(`sold: ${r.message} | coins ${h.count(/^coins$/i)}`);
                    await bot.closeShop();
                } else console.log('openShop horvik failed');
            }
            if (existsSync(STOP_FILE)) break;
        }
    }

    const steps: Record<string, () => Promise<void>> = {
        async scan() { await h.walk(MINE, 'mine', 4); const locs = await sdk.scanNearbyLocs(25);
            console.log(locs.filter(l => /rock/i.test(l.name)).map(l => `${l.name}@${l.x},${l.z}[${l.optionsWithIndex.map(o => o.text)}]`).join('\n')); },
        async bank() { await bank(); },
        async hammer() {
            if (h.has(/^hammer$/i)) return;
            if (!h.has(/^coins$/i)) await bank([[/^coins$/i, 66]]);
            await h.walk(STORE, 'general store');
            if (!(await bot.openShop(/shop ?keeper|assistant/i)).success) { console.log('openShop failed'); return; }
            console.log('hammer:', (await bot.buyFromShop(/^hammer$/i, 1)).success);
            await bot.closeShop();
        },
        async mine() {
            const plan = (process.env.ORES ?? 'iron:28').split(',').map(s => s.split(':')).map(([o, n]) => [o, Number(n)] as [string, number]);
            await mine(plan);
        },
        async smelt() { await smelt(process.env.BAR ?? 'iron'); },
        async anvil() { await anvil(); },
        async iron() {
            let trips = 0, silverDone = true; // 56 silver bars banked already
            await h.tollGate('east'); // may start in Varrock after an anvil run
            while (smithing() < LEVEL) {
                if (existsSync(STOP_FILE)) { rmSync(STOP_FILE, { force: true }); writeFileSync(STOP_FILE + '_LOOP', 'stop'); console.log('STOP file'); break; }
                if (h.has(/^copper ore$/i)) await smelt('bronze');
                if (h.has(/^iron ore$/i) && smithing() >= 15) await smelt('iron');
                if (sdk.getInventory().some(i => !KEEP.test(i.name))) await bank();
                if (smithing() < 15) { await mine([['copper', 13], ['tin', 13]]); await smelt('bronze'); }
                else { await mine(smithing() >= 20 && !silverDone ? [['silver', 2], ['iron', 28]] : [['iron', 28]]); if (smithing() >= 20) silverDone = true; await smelt('iron'); }
                await bank();
                if ((bankedBars.get('iron bar') ?? 0) >= ANVIL_AT && smithing() >= 33) { await anvil('iron platebody'); await h.tollGate('east'); }
                console.log(`TRIP ${++trips}: Smithing ${smithing()} | ${mins()} min`);
            }
            if (smithing() >= LEVEL) { writeFileSync(STOP_FILE + '_LOOP', 'level reached'); console.log(`LEVEL ${LEVEL} REACHED`); }
        },
    };
    if (!steps[STEP]) throw new Error(`unknown STEP=${STEP}`);
    await steps[STEP]();
}, { timeout: 24 * 60 * 60_000 });
