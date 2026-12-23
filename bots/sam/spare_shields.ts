import { join } from 'path';
import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Spare anti-dragon shields ("Dragonfire shield" here) for the other dragon bots, then gifts.
// duke_horacio.rs2 only checks the inventory and worn slots, so: bank our own, ask the Duke, drop it,
// ask again, pick them all up.
//   STEP=shields N=2      bank own shield at Edgeville -> Duke x N -> back, re-equip own, bank spares
//   STEP=give TO=samherb  ITEMS="Dragonfire shield:1,Rune longsword:1,Shark:60"  trade from the Edgeville bank
//     (the receiver waits at Edgeville; bots/<TO>/WANT_GIFT exists while it does)
const STEP = process.env.STEP ?? 'shields';
const N = Number(process.env.N ?? 2);
const TO = process.env.TO ?? 'samherb';
const ITEMS = (process.env.ITEMS ?? 'Dragonfire shield:1,Rune longsword:1,Shark:60').split(',').map(s => s.split(':')).map(([item, n]) => ({ item: item!.trim(), amount: Number(n) }));

const EDGE_BANK = { x: 3094, z: 3492 };
const CASTLE_STAIRS = { x: 3206, z: 3209 };
const DUKE = { x: 3210, z: 3220 };   // L1
const SHIELD = /^dragonfire shield$/i;
const CHOICES = [/seek a shield that will protect me from the dragon's breath/i];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const level = () => sdk.getState()!.player.level;
    const worn = () => sdk.getEquipment().some(e => SHIELD.test(e.name));

    async function edgeBank() {
        for (let i = 0; i < 4 && !(await h.walk(EDGE_BANK, 'edgeville bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank at ${h.pos()}`);
    }

    async function shields() {
        await edgeBank();
        await bot.closeBank();
        if (worn()) await bot.unequipItem(SHIELD);
        await bot.openBank();
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        const coins = sdk.getBankItems().find(i => /^coins$/i.test(i.name));
        if (coins) await bot.withdrawItem(coins, 100);
        await bot.closeBank();

        for (let i = 0; i < 4 && !(await h.walk(CASTLE_STAIRS, 'castle stairs')); i++);
        if (level() === 0) await h.climb('up', /^staircase$/i);
        await h.walk(DUKE, 'duke');
        for (let got = 0; got < N; got++) {
            if (h.has(SHIELD)) { await sdk.sendDropItem(sdk.findInventoryItem(SHIELD)!.slot); await sdk.waitForTicks(2); }
            await h.talk(/duke/i, CHOICES);
            console.log(`shield ${got + 1}: ${h.has(SHIELD)}`);
            if (!h.has(SHIELD)) break;
        }
        for (let tries = 0; tries < 10; tries++) {
            const g = sdk.findGroundItem(SHIELD);
            if (!g) break;
            await bot.pickupItem(g);
        }
        console.log(`spare shields carried: ${h.count(SHIELD)}`);
        await h.walk({ x: 3205, z: 3209 }, 'stairs L1');
        await h.climb('down', /^staircase$/i);

        await edgeBank();
        for (const it of [...sdk.getInventory()].filter(i => !SHIELD.test(i.name))) await bot.depositItem(it, -1);
        for (const it of [...sdk.getInventory()].filter(i => SHIELD.test(i.name)).slice(1)) await bot.depositItem(it, 1);
        await bot.closeBank();
        // One shield back on (it may be a new one; they're the same item).
        if (h.has(SHIELD)) console.log('equip:', (await bot.equipItem(SHIELD)).success);
        await bot.openBank();
        console.log(`worn ${worn()} | banked shields ${sdk.getBankItems().filter(i => SHIELD.test(i.name)).reduce((n, i) => n + i.count, 0)}`);
        await bot.closeBank();
    }

    async function give() {
        await edgeBank();
        for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
        for (const { item, amount } of ITEMS) {
            const it = sdk.getBankItems().find(i => i.name.toLowerCase() === item.toLowerCase());
            if (!it) { console.log(`not banked: ${item}`); continue; }
            await bot.withdrawItem(it, Math.min(amount, it.count), { asNote: amount > 1 });
        }
        await bot.closeBank();
        const give = ITEMS.map(({ item }) => ({ item, amount: sdk.getInventory().filter(i => i.name.toLowerCase() === item.toLowerCase()).reduce((n, i) => n + i.count, 0) }))
            .filter(g => g.amount > 0);
        console.log(`giving ${TO}: ${JSON.stringify(give)}`);
        const res = await bot.serveTrades({
            from: new RegExp(`^${TO}$`, 'i'), give, maxTrades: 1, timeout: 60 * 60_000,
            onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
        });
        console.log(`serveTrades: ${res.success} ${res.message ?? ''}`);
    }

    if (STEP === 'shields') await shields();
    else if (STEP === 'give') await give();
    else throw new Error(`unknown STEP=${STEP}`);
}, { timeout: 2 * 60 * 60_000 });
