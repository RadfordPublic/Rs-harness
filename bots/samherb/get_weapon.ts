import { runScript } from '../../sdk/runner';

// Weapon upgrade: meet samwood at Varrock west bank, take a coin gift, buy an adamant longsword
// from the Varrock sword shop, wield it and bank the old weapon. Same file in samherb/ and samfish/.
//   MIN=2500 bun --env-file=bots/<bot>/bot.env bots/<bot>/get_weapon.ts
const MIN = Number(process.env.MIN ?? 2500);
const BANK = { x: 3185, z: 3436 };
const SHOP = { x: 3204, z: 3398 };
const WEAPON = /^adamant longsword$/i;

await runScript(async ({ bot, sdk }) => {
    const me = () => sdk.getState()!.player;
    const coins = () => sdk.getInventory().filter(i => /^coins$/i.test(i.name)).reduce((n, i) => n + i.count, 0);
    async function go(t: { x: number; z: number }, label: string) {
        for (let i = 0; i < 6; i++) {
            const r = await bot.walkTo(t.x, t.z, 3);
            if (Math.hypot(me().worldX - t.x, me().worldZ - t.z) <= 4) return;
            console.log(`walk ${label}: ${r.message} now ${me().worldX},${me().worldZ}`);
        }
        throw new Error(`could not reach ${label}`);
    }

    if (sdk.getEquipment().some(e => WEAPON.test(e.name))) { console.log('already wielding', WEAPON); return; }
    await go(BANK, 'varrock west bank');
    const start = Date.now();
    while (coins() < MIN) {
        if (Date.now() - start > 60 * 60_000) throw new Error('no gift from samwood in 60 min');
        if (!sdk.findNearbyPlayer(/^samwood$/i)) { await sdk.waitForTicks(10); continue; }
        const r = await bot.trade('samwood', { want: [], requestTimeout: 30_000, timeout: 60_000, retryOnBusy: true });
        console.log(`trade: ${r.success} ${r.message ?? ''} | coins ${coins()}`);
        if (!r.success) await sdk.waitForTicks(5);
    }

    await go(SHOP, 'sword shop');
    const o = await bot.openShop(/^shop keeper$|^shop assistant$/i);
    if (!o.success) throw new Error(`shop: ${o.message}`);
    const it = sdk.getState()!.shop.shopItems.find(i => WEAPON.test(i.name));
    console.log(`shop: ${it ? `${it.buyPrice}gp x${it.count}` : 'not stocked'} | coins ${coins()}`);
    const b = await bot.buyFromShop(WEAPON, 1);
    console.log('bought:', b.success, b.message ?? '');
    await bot.closeShop();
    const old = sdk.getEquipment().find(e => /sword|scimitar|dagger|axe|mace/i.test(e.name))?.name;
    console.log('wield:', (await bot.equipItem(WEAPON)).success, '| replaced', old);

    await go(BANK, 'varrock west bank');
    if ((await bot.openBank()).success) {
        if (old) await bot.depositItem(new RegExp(`^${old}$`, 'i'), -1);
        await bot.closeBank();
    }
    console.log('equipment:', sdk.getEquipment().map(e => e.name).join(', '), '| coins', coins());
}, { timeout: 90 * 60_000 });
