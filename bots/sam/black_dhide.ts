import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Black d'hide for samrange: bank -> Al Kharid tanner -> needle on the leather -> bank the pieces at Al Kharid.
// Vambraces (1 leather) and chaps (2) need Ranged 70; the body (3) also needs Defence 40.
//   MAKE="vambraces,chaps,body"  bun --env-file=bots/sam/bot.env bots/sam/black_dhide.ts
const MAKE = (process.env.MAKE ?? 'vambraces,chaps,body').split(',').map(s => s.trim().toLowerCase());
const NEED = { vambraces: 1, chaps: 2, body: 3 } as Record<string, number>;
const KHARID_BANK = { x: 3269, z: 3167 };
const DRAYNOR_BANK = { x: 3092, z: 3245 };   // coins for the 10gp toll gate
const TANNER = { x: 3275, z: 3192 };
const DOMMIK = { x: 3321, z: 3194 };          // crafting shop: needle, thread
const TAN_BLACK_ALL = 8710;                   // tanner:com_118
// Every dragonhide is just "Dragonhide" (and "Dragon leather"), so go by item id.
const HIDE = 1747, LEATHER = 2509;
const PRODUCTS = [2491, 2497, 2503];   // vambraces, chaps, body

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const coins = () => h.count(/^coins$/i);
    const far = async (t: { x: number; z: number }, label: string) => { for (let i = 0; i < 10 && !(await h.walk(t, label, 2)); i++); };
    const hides = MAKE.reduce((n, m) => n + (NEED[m] ?? 0), 0);
    const inv = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((n, i) => n + i.count, 0);
    const slot = (id: number) => sdk.getInventory().find(i => i.id === id);

    if (sdk.getState()!.player.level > 0) await h.climb('down', /staircase|ladder/i);
    if (sdk.getState()!.player.worldX < 3268 && coins() < 50) {
        await far(DRAYNOR_BANK, 'draynor bank');
        await bot.openBank();
        await bot.withdrawItem(/^coins$/i, 1000);
        await bot.closeBank();
    }
    await far(KHARID_BANK, 'al kharid bank');
    await bot.openBank();
    for (const n of [...new Set(sdk.getInventory().filter(i => !/^(coins|needle|thread)$/i.test(i.name)).map(i => i.name))])
        await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
    if (coins() < 500) await bot.withdrawItem(/^coins$/i, 1000);
    if (!h.has(/^needle$/i)) await bot.withdrawItem(/^needle$/i, 1);
    if (h.count(/^thread$/i) < 5) await bot.withdrawItem(/^thread$/i, 10);
    const bankHide = sdk.getBankItems().find(i => i.id === HIDE);
    if (bankHide) await bot.withdrawItem(bankHide, hides);
    await bot.closeBank();
    if (h.count(/^thread$/i) < 5 || !h.has(/^needle$/i)) {
        await h.walk(DOMMIK, 'dommik', 2);
        if ((await bot.openShop(/^dommik$/i)).success) {
            if (!h.has(/^needle$/i)) await bot.buyFromShop(/^needle$/i, 1);
            await bot.buyFromShop(/^thread$/i, 20);
            await bot.closeShop();
        }
    }
    console.log(`hides ${inv(HIDE)} needle ${h.has(/^needle$/i)} thread ${h.count(/^thread$/i)} coins ${coins()}`);
    if (inv(HIDE) < hides || !h.has(/^needle$/i) || !h.has(/^thread$/i)) throw new Error('missing hides, needle or thread');

    await h.walk(TANNER, 'tanner', 2);
    await bot.interactNpc(/^(ellis|tanner)$/i, /trade/i);
    await sdk.waitForCondition(s => !!s.interface?.isOpen, 5_000).catch(() => {});
    await sdk.sendClickComponent(TAN_BLACK_ALL);
    await sdk.waitForCondition(() => inv(LEATHER) > 0, 5_000).catch(() => {});
    await bot.closeInterface();
    console.log('leather:', inv(LEATHER));

    for (const m of MAKE) {
        const needle = sdk.findInventoryItem(/^needle$/i), leather = slot(LEATHER);
        if (!needle || !leather || inv(LEATHER) < NEED[m]!) { console.log(`not enough leather for ${m}`); continue; }
        const before = inv(LEATHER);
        await sdk.sendUseItemOnItem(needle.slot, leather.slot);
        await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {});
        const opts = sdk.getState()!.dialog.options;
        // Make X | Make 10 | Make 5 | <product> per item: "Make 1" is the product's own option.
        const pick = opts.find(o => new RegExp(m === 'body' ? 'body|armour' : m, 'i').test(o.text) && !/make/i.test(o.text));
        if (!pick) { console.log(`${m}: menu`, opts.map(o => o.text.trim()).join(' | ')); await bot.dismissBlockingUI(); continue; }
        await sdk.sendClickDialog(pick.index);
        await sdk.waitForCondition(() => inv(LEATHER) < before, 8_000).catch(() => {});
        if (sdk.getState()!.dialog.isOpen) await bot.dismissBlockingUI();   // level-up
        console.log(`${m}: leather ${before} -> ${inv(LEATHER)}`);
    }
    const made = sdk.getInventory().filter(i => PRODUCTS.includes(i.id)).map(i => i.name);
    console.log('made:', made.join(', '));

    await far(KHARID_BANK, 'al kharid bank');
    await bot.openBank();
    for (const n of [...new Set(sdk.getInventory().filter(i => !/^(coins)$/i.test(i.name)).map(i => i.name))])
        await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
    await bot.closeBank();
    console.log('done:', made.join(', '));
}, { timeout: 30 * 60_000 });
