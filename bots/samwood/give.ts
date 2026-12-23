import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// One-off hand-off: carry GIVE gp from Seers' bank to Edgeville bank and trade it to sam.
//   STEP=give (default): bank inventory at Seers', withdraw GIVE coins, walk to Edgeville, serve one trade.
//   STEP=back: walk Edgeville -> Seers' bank and bank whatever is carried.
//   TO=samherb|samfish N=2 MEET=varrock: serve N trades (GIVE/N gp each) to those bots at Varrock west bank.
const STEP = process.env.STEP ?? 'give';
const GIVE = Number(process.env.GIVE ?? 500_000);
const SEERS_BANK = { x: 2725, z: 3491 };
const EDGE_BANK = { x: 3094, z: 3491 };
const VARROCK_BANK = { x: 3185, z: 3436 };
const MEET = process.env.MEET === 'varrock' ? VARROCK_BANK : EDGE_BANK;
const TO = process.env.TO ?? 'sam';
const N = Number(process.env.N ?? 1);
const COINS = 995;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const invId = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((n, i) => n + i.count, 0);
    const bankId = (id: number) => sdk.getBankItems().find(i => i.id === id);
    const hp = () => `HP ${sdk.getSkill('Hitpoints')?.level}/${sdk.getSkill('Hitpoints')?.baseLevel}`;

    async function bankAll() {
        const r = await bot.openBank();
        if (!r.success) throw new Error(`bank: ${r.message}`);
        for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1);
        await sdk.waitForTicks(1);
    }

    // walkTo gives up eventually; retry from wherever we got to.
    async function go(t: { x: number; z: number }, label: string) {
        for (let i = 0; i < 8; i++) {
            const r = await bot.walkTo(t.x, t.z, 3, { timeout: 15 * 60_000 });
            console.log(`walk ${label} #${i + 1}: ${r.success ? 'ok' : r.message} now ${h.pos()} ${hp()}`);
            if (r.success) return;
            await sdk.waitForTicks(3);
        }
        throw new Error(`could not reach ${label}`);
    }

    if (STEP === 'give') {
        // The alch loop may have been stopped upstairs at the spinning wheel.
        if (sdk.getState()!.player!.level > 0) await h.climb('down', /^(ladder|stairs|staircase)$/i);
        await h.walk(SEERS_BANK, "Seers' bank");
        await bankAll();
        const gp = bankId(COINS);
        if (!gp || gp.count < GIVE) throw new Error(`only ${gp?.count ?? 0} gp banked`);
        await bot.withdrawItem(gp, GIVE);
        await sdk.waitForCondition(() => invId(COINS) >= GIVE, 5_000).catch(() => {});
        console.log(`bank gp before: ${gp.count}; carrying ${invId(COINS)}`);
        await bot.closeBank();
        await go(MEET, 'meeting bank');
        console.log(`at Edgeville with ${invId(COINS)} gp, waiting for sam's trade`);
        const res = await bot.serveTrades({
            from: new RegExp(`^(${TO})$`, 'i'),
            give: [{ item: 'Coins', amount: Math.floor(GIVE / N) }],
            maxTrades: N,
            timeout: 45 * 60_000,
            onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
        });
        console.log(`serveTrades: ${res.success} ${res.reason} ${res.message}; carrying ${invId(COINS)} gp`);
        // Leave whatever is left in Edgeville bank's hands for the walk back.
        const r = await bot.openBank();
        if (r.success) {
            for (const item of [...sdk.getInventory()]) await bot.depositItem(item, -1);
            await sdk.waitForTicks(1);
            console.log(`Edgeville bank now holds ${bankId(COINS)?.count ?? 0} gp`);
            await bot.closeBank();
        }
    }

    if (STEP === 'back') {
        await go(SEERS_BANK, "Seers' bank");
        await bankAll();
        console.log(`Seers' bank: ${bankId(COINS)?.count ?? 0} gp`);
        // seers.ts loop expects these in the inventory (it only re-withdraws nature runes).
        for (const re of [/^knife$/i, /^steel axe$/i, /^nature rune$/i]) {
            const it = sdk.getBankItems().find(i => re.test(i.name));
            if (it) await bot.withdrawItem(it, it.count);
        }
        await sdk.waitForTicks(2);
        console.log(`inventory: ${sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', ')}`);
        await bot.closeBank();
    }
}, { timeout: 3 * 60 * 60_000 });
