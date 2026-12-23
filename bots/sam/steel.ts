import { existsSync, rmSync } from 'fs';
import { join } from 'path';
import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { helpers } from '../shared/lib';

// sam: Mining + Smithing on steel (MAX_SAM.md). Mining Guild iron + coal -> Falador furnace -> Falador east bank;
// every ANVIL_AT banked bars, Varrock west anvil: steel platelegs (<48) / platebodies, high alched on the spot.
//   STEP=loop [LEVEL=99] [ANVIL_AT=100]   until Smithing LEVEL; STOP file ends it after a bank visit
//   STEP=pick                              buy a rune pickaxe from Nurmof (Dwarven Mine)
//   STEP=mine | smelt | anvil              one piece of the loop
const STEP = process.env.STEP ?? 'loop';
const LEVEL = Number(process.env.LEVEL ?? 99);
const ANVIL_AT = Number(process.env.ANVIL_AT ?? 100);
const STOP_FILE = join(import.meta.dir, 'STOP');

const BANK = { x: 3013, z: 3355 };          // Falador east
const GUILD_TOP = { x: 3021, z: 3339 };     // guild ladder (3019, 3339)
const GUILD_BOTTOM = { x: 3021, z: 9739 };
const MINE = { x: 3040, z: 9762 };          // coal 9732-9763, iron (3036-3045, 9769-9777)
const FURNACE = { x: 2972, z: 3369 };       // furnace (2975, 3368)
const VARROCK_BANK = { x: 3185, z: 3436 };
const ANVIL = { x: 3189, z: 3424 };
const MINE_STAIRS = { x: 3059, z: 3378 };   // Falador -> Dwarven Mine
const NURMOF = { x: 2998, z: 9844 };
const KEEP = /^rune pickaxe$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1;
    const coins = () => h.count(/^coins$/i);
    const me = () => sdk.getState()!.player;
    const underground = () => me().worldZ > 6400;
    const started = Date.now();
    const mins = () => ((Date.now() - started) / 60_000).toFixed(1);
    const IRON = /^iron ore$/i, COAL = /^coal$/i, BAR = /^steel bar$/i;

    async function far(t: { x: number; z: number }, label: string, tol = 3) {
        for (let i = 0; i < 6; i++) if (await h.walk(t, label, tol)) return true;
        return false;
    }

    let bankedBars = 0;
    async function bank(withdraw: [RegExp, number][] = []) {
        if (underground()) await upLadder();
        await far(BANK, 'falador east bank');
        const o = await bot.openBank();
        if (!o.success) throw new Error(`openBank: ${o.message} at ${h.pos()}`);
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))])
            await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        if (!h.has(KEEP)) {
            const pick = ['rune', 'adamant', 'mithril', 'steel', 'iron', 'bronze']
                .map(m => sdk.getBankItems().find(i => i.name.toLowerCase() === `${m} pickaxe`)).find(Boolean);
            if (pick && !sdk.getEquipment().some(e => KEEP.test(e.name))) await bot.withdrawItem(pick, 1);
        }
        for (const [re, n] of withdraw) {
            const it = sdk.getBankItems().find(i => re.test(i.name));
            if (it) await bot.withdrawItem(it, n);
        }
        bankedBars = sdk.getBankItems().find(i => BAR.test(i.name))?.count ?? 0;
        console.log(`BANK: ${bankedBars} steel bars | Mining ${lvl('Mining')} Smithing ${lvl('Smithing')} Magic ${lvl('Magic')} | ${mins()} min`);
        await bot.closeBank();
    }

    async function downLadder() {
        await far(GUILD_TOP, 'guild ladder', 2);
        if (!(await h.climb('down', /ladder/i)) || !underground()) throw new Error(`guild ladder down failed at ${h.pos()}`);
    }
    async function upLadder() {
        await far(GUILD_BOTTOM, 'guild ladder bottom', 2);
        if (!(await h.climb('up', /ladder/i)) || underground()) throw new Error(`guild ladder up failed at ${h.pos()}`);
    }

    // One inventory: iron and coal 1:2 (9 + 18 with the pickaxe in the pack).
    async function mine() {
        if (!h.has(KEEP) && !sdk.getEquipment().some(e => KEEP.test(e.name))) throw new Error('no pickaxe');
        if (!underground()) await downLadder();
        await far(MINE, 'guild mine', 5);
        const skip = new Map<string, number>();
        let fails = 0;
        while (h.freeSlots() > 0 && fails < 30) {
            let wantIron = h.count(IRON) * 2 < h.count(COAL) + 2 && h.count(IRON) < Math.floor((h.freeSlots() + h.count(IRON) + h.count(COAL)) / 3);
            const locs = await sdk.scanNearbyLocs(30);
            const find = (rock: RegExp) => locs.filter(l => rock.test(l.name)
                && l.optionsWithIndex.some(o => /^mine$/i.test(o.text)) && l.reachable !== false
                && (skip.get(`${l.x},${l.z}`) ?? 0) < Date.now()).sort((a, b) => a.distance - b.distance);
            let rocks = find(wantIron ? /iron/i : /coal/i);
            // All the wanted rocks depleted: mine the other ore meanwhile, unless that breaks the 1:2 ratio badly.
            if (!rocks.length && (wantIron ? h.count(COAL) < 2 * Math.floor((h.freeSlots() + h.count(IRON) + h.count(COAL)) / 3) : true)) { wantIron = !wantIron; rocks = find(wantIron ? /iron/i : /coal/i); }
            const item = wantIron ? IRON : COAL;
            if (!rocks.length) {
                if (++fails === 1) console.log('no rocks:', locs.filter(l => /rock/i.test(l.name)).slice(0, 8).map(l => `${l.name}@${l.x},${l.z} d${l.distance} r${l.reachable} [${l.optionsWithIndex.map(o => o.text)}]`).join('; '));
                await sdk.waitForTicks(3); continue;
            }
            const before = h.count(item);
            await bot.interactLoc(rocks[0], /^mine$/i);
            const ok = await sdk.waitForCondition(() => h.count(item) > before || !!sdk.getState()?.dialog.isOpen, 30_000).then(() => true, () => false);
            await bot.dismissBlockingUI();
            if (h.count(item) > before) { fails = 0; continue; }
            fails++; skip.set(`${rocks[0].x},${rocks[0].z}`, Date.now() + (ok ? 5_000 : 20_000));
        }
        console.log(`mined: iron ${h.count(IRON)} coal ${h.count(COAL)} | Mining ${lvl('Mining')}`);
    }

    async function smelt() {
        if (underground()) await upLadder();
        await far(FURNACE, 'falador furnace', 2);
        for (let attempt = 0; attempt < 3 && h.has(IRON) && h.count(COAL) >= 2; attempt++) {
            const furnace = sdk.findNearbyLoc(/furnace/i, { withOption: /smelt/i });
            if (!furnace) { await h.scan('no furnace', 6); return; }
            for (let i = 0; i < 40 && h.has(IRON) && h.count(COAL) >= 2; i++) {
                const ore = sdk.findInventoryItem(IRON)!;
                const before = h.count(IRON);
                await sdk.sendUseItemOnLoc(ore.slot, furnace.x, furnace.z, furnace.id);
                await sdk.waitForTicks(2);
                if (sdk.getState()?.dialog.isOpen) await sdk.clickDialogByText(/steel/i).catch(() => sdk.sendClickDialog(0));
                await sdk.waitForCondition(() => h.count(IRON) < before, 8_000).catch(() => {});
                await bot.dismissBlockingUI();
            }
        }
        console.log(`smelted: ${h.count(BAR)} steel bars, ${h.count(IRON)} iron ${h.count(COAL)} coal left | Smithing ${lvl('Smithing')}`);
    }

    // Varrock west: smith every banked bar, high alch the products (staff of fire or fire runes).
    async function anvil() {
        if (underground()) await upLadder();
        let made = 0, alched = 0;
        while (true) {
            const product = lvl('Smithing') >= 48 ? 'steel platebody' : 'steel platelegs';
            const per = product === 'steel platebody' ? 5 : 3;
            await far(VARROCK_BANK, 'varrock west bank');
            if (!(await bot.openBank()).success) throw new Error(`varrock bank at ${h.pos()}`);
            for (const n of [...new Set(sdk.getInventory().filter(i => !/^(hammer|nature rune|fire rune|coins)$/i.test(i.name) && !KEEP.test(i.name)).map(i => i.name))])
                await bot.depositItem(new RegExp(`^${n}$`, 'i'), -1);
            const staff = sdk.getEquipment().some(e => /staff of fire/i.test(e.name));
            if (!h.has(/^hammer$/i)) await bot.withdrawItem(/^hammer$/i, 1);
            if (!h.has(/^nature rune$/i)) await bot.withdrawItem(/^nature rune$/i, -1);
            if (!staff && !h.has(/^fire rune$/i)) await bot.withdrawItem(/^fire rune$/i, -1);
            const have = sdk.getBankItems().find(i => BAR.test(i.name))?.count ?? 0;
            if (have < per || !h.has(/^hammer$/i)) { await bot.closeBank(); console.log(`anvil: ${have} bars left`); break; }
            const it = sdk.getBankItems().find(i => BAR.test(i.name))!;
            await bot.withdrawItem(it, Math.min(have, Math.floor(h.freeSlots() / per) * per));
            await bot.closeBank();
            await far(ANVIL, 'varrock anvil', 2);
            let fails = 0;
            while (h.count(BAR) >= per && fails < 4) {
                const r = await bot.smithAtAnvil(product);
                if (!r.success) { fails++; await bot.dismissBlockingUI(); await sdk.waitForTicks(3); continue; }
                fails = 0; made++;
            }
            await sdk.waitForTicks(4);   // let the last smith finish before casting
            await bot.closeInterface().catch(() => {});
            const re = new RegExp(`^${product}$`, 'i');
            for (let p = sdk.findInventoryItem(re); p && h.has(/^nature rune$/i); p = sdk.findInventoryItem(re)) {
                const before = coins();
                await sdk.sendSpellOnItem(p.slot, Spells.HIGH_ALCHEMY);
                await sdk.waitForCondition(() => coins() > before, 5_000).catch(() => {});
                if (coins() === before) {
                    console.log(`alch did nothing: inv ${sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', ')} | worn ${sdk.getEquipment().map(e => e.name).join(', ')} | ${h.messages().slice(-3).join(' / ')}`);
                    break;
                }
                alched++;
                await sdk.waitForTicks(3);
            }
            console.log(`ANVIL: ${made} made, ${alched} alched | Smithing ${lvl('Smithing')} Magic ${lvl('Magic')} | coins ${coins()} | ${mins()} min`);
            if (fails >= 4 && h.count(BAR) >= per) throw new Error('smithAtAnvil keeps failing');
        }
        // Everything back in the bank, then home to Falador.
        if (!(await bot.openBank()).success) throw new Error('varrock bank');
        for (const n of [...new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.name))])
            await bot.depositItem(new RegExp(`^${n}$`, 'i'), -1);
        await bot.closeBank();
        await far(BANK, 'falador east bank');
    }

    async function pick() {
        if (sdk.getInventory().concat(sdk.getEquipment()).some(i => /^rune pickaxe$/i.test(i.name))) return;
        if (coins() < 40_000) await bank([[/^coins$/i, 40_000]]);
        if (!underground()) {
            // The cellar stairs (3059, 3376) only work from the north side.
            await far(MINE_STAIRS, 'dwarven mine stairs', 0);
            const st = (await sdk.scanNearbyLocs(4)).find(l => l.id === 1733);
            if (st) await bot.interactLoc(st, /down/i);
            await sdk.waitForCondition(() => underground(), 10_000).catch(() => {});
        }
        await far(NURMOF, 'nurmof', 3);
        if (!(await bot.openShop(/nurmof/i)).success) throw new Error(`nurmof shop at ${h.pos()}`);
        console.log('rune pickaxe:', (await bot.buyFromShop(/^rune pickaxe$/i, 1)).message);
        await bot.closeShop();
        await far({ x: 3058, z: 9776 }, 'mine stairs bottom', 2);
        await h.climb('up', /stair/i);
        await bank();
    }

    const steps: Record<string, () => Promise<void>> = {
        pick, mine, smelt, anvil, bank: () => bank(),
        async loop() {
            let trips = 0;
            if (h.count(BAR) || sdk.getInventory().some(i => !KEEP.test(i.name) && !IRON.test(i.name) && !COAL.test(i.name))) await bank();
            while (lvl('Smithing') < LEVEL) {
                if (existsSync(STOP_FILE)) { rmSync(STOP_FILE, { force: true }); console.log('STOP file'); break; }
                await mine();
                await smelt();
                await bank();
                if (bankedBars >= ANVIL_AT) await anvil();
                console.log(`TRIP ${++trips}: Mining ${lvl('Mining')} Smithing ${lvl('Smithing')} | ${mins()} min`);
            }
            if (lvl('Smithing') >= LEVEL) console.log(`LEVEL ${LEVEL} REACHED`);
        },
    };
    if (!steps[STEP]) throw new Error(`unknown STEP=${STEP}`);
    await steps[STEP]();
}, { timeout: 24 * 60 * 60_000 });
