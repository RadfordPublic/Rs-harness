import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// One magic shortbow (Fletching 80) for samrange, from the magic trees south of Seers' (by the Sorcerer's Tower).
//   STEP=make            Seers' bank -> chop one magic log -> knife -> bow string -> bank at Seers'
//   STEP=give TO=samrange  carry the bow to Edgeville bank and trade it (receiver: shared/get_gift.ts FROM=samwood)
// Walk back afterwards with give.ts STEP=back.
const STEP = process.env.STEP ?? 'make';
const TO = process.env.TO ?? 'samrange';
const SEERS_BANK = { x: 2725, z: 3491 };
const EDGE_BANK = { x: 3094, z: 3491 };
const MAGIC_TREES = { x: 2700, z: 3400 };   // (2698-2705, 3396-3398)
const MAGIC_LOGS = 1513, UNSTRUNG = 72, BOW = 861, BOW_STRING = 1777;
const KEEP = /^(knife|staff of fire|steel axe|nature rune)$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player;
    const inv = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((n, i) => n + i.count, 0);
    const dist = (p: { x: number; z: number }) => Math.hypot(p.x - me().worldX, p.z - me().worldZ);

    async function seersBank() {
        if (me().level > 0) await h.climb('down', /^(ladder|stairs|staircase)$/i);
        for (let i = 0; i < 4 && dist(SEERS_BANK) > 4; i++) await h.walk(SEERS_BANK, "Seers' bank");
        if (!(await bot.openBank()).success) throw new Error(`Seers' bank at ${h.pos()}`);
        for (const it of sdk.getInventory().filter(i => !KEEP.test(i.name) && i.id !== BOW)) await bot.depositItem(it, -1);
    }

    if (STEP === 'make') {
        await seersBank();
        for (const re of [/^knife$/i, /^steel axe$/i]) if (!h.has(re)) await bot.withdrawItem(re, 1).catch(() => {});
        const s = sdk.getBankItems().find(i => i.id === BOW_STRING);
        if (s && !inv(BOW_STRING)) await bot.withdrawItem(s, 1);
        await bot.closeBank();
        if (!h.has(/^knife$/i) || !inv(BOW_STRING)) throw new Error('need a knife and a bow string');
        await h.walk(MAGIC_TREES, 'magic trees');
        for (let misses = 0; !inv(MAGIC_LOGS) && misses < 20;) {
            const tree = sdk.getNearbyLocs().filter(l => /^magic tree$/i.test(l.name)).sort((a, b) => dist(a) - dist(b))[0];
            if (!tree) { misses++; await h.walk(MAGIC_TREES, 'magic trees'); await sdk.waitForTicks(5); continue; }
            misses = (await bot.chopTree(tree)).success ? misses : misses + 1;
        }
        console.log('magic logs:', inv(MAGIC_LOGS));
        if (!inv(MAGIC_LOGS)) throw new Error('no magic log');
        const f = await bot.fletchLogs('short');
        console.log('fletch:', f.message, '| unstrung', inv(UNSTRUNG));
        const bow = sdk.getInventory().find(i => i.id === UNSTRUNG), str = sdk.getInventory().find(i => i.id === BOW_STRING);
        if (bow && str) {
            await sdk.sendUseItemOnItem(str.slot, bow.slot);
            await sdk.waitForCondition(() => inv(BOW) > 0, 8_000).catch(() => {});
            if (sdk.getState()!.dialog.isOpen) await bot.dismissBlockingUI();
        }
        console.log('magic shortbow:', inv(BOW));
        if (!inv(BOW)) throw new Error('no magic shortbow');
        await seersBank();   // keeps the bow in the inventory
        await bot.closeBank();
        console.log('done: magic shortbow carried');
    } else if (STEP === 'give') {
        if (!inv(BOW)) {
            await seersBank();
            const b = sdk.getBankItems().find(i => i.id === BOW);
            if (b) await bot.withdrawItem(b, 1);
            await bot.closeBank();
        }
        if (!inv(BOW)) throw new Error('no magic shortbow to give');
        console.log(`walking to Edgeville with HP ${sdk.getSkill('Hitpoints')?.level}`);
        await bot.walkTo(EDGE_BANK.x, EDGE_BANK.z, 3, { timeout: 20 * 60_000 });
        for (let i = 0; i < 3 && dist(EDGE_BANK) > 4; i++) await h.walk(EDGE_BANK, 'edgeville bank');
        const res = await bot.serveTrades({
            from: new RegExp(`^${TO}$`, 'i'), give: [{ item: 'Magic shortbow', amount: 1 }], maxTrades: 1, timeout: 60 * 60_000,
            onTrade: t => console.log(`trade: ${t.success ? 'ok' : 'fail'} ${t.message ?? ''}`),
        });
        console.log(`done: serveTrades ${res.success} ${res.message ?? ''}`);
    } else throw new Error(`unknown STEP=${STEP}`);
}, { timeout: 60 * 60_000 + 30 * 60_000 });
