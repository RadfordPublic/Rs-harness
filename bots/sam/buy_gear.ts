import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Rune platebody from Oziach (Edgeville) and rune platelegs (+ optional rune longsword) from Scavvo,
// upstairs in the Champions' Guild (Varrock, 32 QP). Coins come from Edgeville bank; wears what it buys.
//   STEP=all|oziach|scavvo  LONGSWORD=1 to also buy a rune longsword
//   ADDY_BODY=1  also buy an adamant platebody from Valaine (next to Scavvo); a rune platebody needs Dragon Slayer
//   GIFT=1  buy for another bot: buy even when already worn, don't wear, bank the buys at Edgeville
const STEP = process.env.STEP ?? 'all';
const GIFT = !!process.env.GIFT;
const BANK = { x: 3094, z: 3491 };
const OZIACH = { x: 3068, z: 3516 };
const GUILD = { x: 3191, z: 3360 };   // inside the Champions' Guild, by the Guild master

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const coins = () => h.count(/^coins$/i);
    async function far(t: { x: number; z: number }, label: string, tol = 2) {
        for (let i = 0; i < 10 && !(await h.walk(t, label, tol)); i++);
    }
    async function coinsFromBank(min: number) {
        if (coins() >= min && h.freeSlots() >= 4) return;
        await far(BANK, 'edgeville bank');
        await bot.openBank();
        // Shop buys need free slots: bank everything but coins (dragon trips leave sharks and leather).
        for (const it of sdk.getInventory().filter(i => !/^coins$/i.test(i.name))) await bot.depositItem(it, -1);
        await bot.withdrawItem(/^coins$/i, -1);
        await bot.closeBank();
        console.log('coins:', coins());
    }
    async function buy(re: RegExp) {
        const it = sdk.getState()!.shop.shopItems.find(i => re.test(i.name));
        console.log(`shop ${re}: ${it ? `${it.buyPrice}gp x${it.count}` : 'not stocked'} | coins ${coins()}`);
        if (!it || it.count < 1 || it.buyPrice > coins()) return false;
        const before = coins();
        const r = await bot.buyFromShop(re, 1);
        console.log(`  bought: ${r.success} ${r.message ?? ''} paid ${before - coins()}`);
        return h.has(re);
    }
    async function wear(re: RegExp) {
        if (h.has(re)) console.log(`wear ${re}:`, (await bot.equipItem(re)).success);
    }

    async function oziach() {
        if (!GIFT && sdk.getEquipment().some(e => /^rune platebody$/i.test(e.name))) return;
        await coinsFromBank(70_000);
        await far(OZIACH, 'oziach');
        await bot.interactNpc(/^oziach$/i, /trade/i);
        await sdk.waitForCondition(s => s.dialog.isOpen || s.shop.isOpen, 8_000).catch(() => {});
        if (!sdk.getState()!.shop.isOpen) await h.chat([/rune plate/i]);
        await sdk.waitForCondition(s => s.shop.isOpen, 8_000).catch(() => {});
        if (!sdk.getState()!.shop.isOpen) { await h.scan('oziach shop'); return; }
        await buy(/^rune platebody$/i);
        await bot.closeShop();
        if (!GIFT) await wear(/^rune platebody$/i);
    }

    async function scavvo() {
        await coinsFromBank(80_000);
        if (sdk.getState()!.player.level === 0) {
            await far(GUILD, 'champions guild');
            // The staircase (3188, 3355) says "I can't reach that!" from its west side; climb from (3190, 3356).
            await bot.walkTo(3190, 3356, 0);
            await h.climb('up', /staircase|stairs/i);
        }
        const o = await bot.openShop(/^scavvo$/i);
        if (!o.success) { await h.scan('scavvo'); return; }
        console.log('stock:', sdk.getState()!.shop.shopItems.map(i => `${i.name} ${i.buyPrice}gp x${i.count}`).join(', '));
        if (GIFT || !sdk.getEquipment().some(e => /^rune platelegs$/i.test(e.name))) await buy(/^rune platelegs$/i);
        if (process.env.LONGSWORD) await buy(/^rune longsword$/i);
        await bot.closeShop();
        if (process.env.ADDY_BODY) {
            const v = await bot.openShop(/^valaine$/i);
            if (!v.success) await h.scan('valaine');
            else { await buy(/^adamant platebody$/i); await bot.closeShop(); }
        }
        if (!GIFT) await wear(/^rune platelegs$/i);
        if (process.env.LONGSWORD && !GIFT) await wear(/^rune longsword$/i);
        await h.climb('down', /staircase|stairs/i);
    }

    // Leave Zanaris (underground, z > 9000) by the entrance-room ladder (3222, 9588); it lands at the Lumbridge swamp shed.
    if (sdk.getState()!.player.worldZ > 9000) {
        await far({ x: 3222, z: 9589 }, 'zanaris ladder', 2);
        const ladder = (await sdk.scanNearbyLocs(10)).filter(l => /ladder/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
        if (ladder) {
            await bot.interactLoc(ladder, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen, 10_000).catch(() => {});
            await h.chat([/ready to leave/i]);
            await sdk.waitForCondition(s => s.player.worldZ < 9000, 15_000).catch(() => {});
        }
        console.log('left zanaris:', sdk.getState()!.player.worldX, sdk.getState()!.player.worldZ);
        if (sdk.getState()!.player.worldZ > 9000) { await h.scan('zanaris exit'); return; }
    }
    if (STEP === 'all' || STEP === 'oziach') await oziach();
    if (STEP === 'all' || STEP === 'scavvo') await scavvo();
    if (GIFT) {
        await far(BANK, 'edgeville bank');
        await bot.openBank();
        for (const it of sdk.getInventory().filter(i => /^(rune (platebody|platelegs|longsword)|adamant platebody)$/i.test(i.name))) await bot.depositItem(it, -1);
        console.log('banked rune:', sdk.getBankItems().filter(i => /^(rune|adamant) /i.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
        await bot.closeBank();
    }
    console.log('equipment:', sdk.getEquipment().map(e => e.name).join(', '), '| coins', coins());
}, { timeout: 30 * 60_000 });
