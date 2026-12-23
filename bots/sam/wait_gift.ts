import { runScript } from '../../sdk/runner';
import { helpers } from './lib';

// Chop trees beside Edgeville bank (WC for Lost City) while waiting for a coin gift from another bot.
// Whenever FROM is in view, sam requests a trade with want: [] (accepts the gift) and retries.
// Stops once Coins >= AMOUNT are in the inventory, then banks them. Gives up after MAX_MINUTES.
//   FROM=samwood AMOUNT=500000 MAX_MINUTES=45 bun bots/sam/wait_gift.ts
const FROM = process.env.FROM ?? 'samwood';
const AMOUNT = Number(process.env.AMOUNT ?? 500_000);
const MAX_MINUTES = Number(process.env.MAX_MINUTES ?? 45);
const BANK = { x: 3094, z: 3491 };
// Normal trees north of the bank (within view of it), willows to the east from WC 30.
const TREES = [{ x: 3090, z: 3503 }, { x: 3103, z: 3511 }];
const WILLOWS = [{ x: 3111, z: 3487 }, { x: 3113, z: 3494 }];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const coins = () => h.count(/^coins$/i);
    const wc = () => sdk.getSkill('Woodcutting')?.baseLevel ?? 1;
    const fromRe = new RegExp(`^${FROM}$`, 'i');
    const t0 = Date.now();
    const mins = () => (Date.now() - t0) / 60_000;

    // Bronze axe from the bank; keep lobsters out of the way.
    if (!h.has(/axe$/i) && !sdk.getEquipment().some(e => /axe$/i.test(e.name))) {
        await h.walk(BANK, 'bank', 2);
        await bot.openBank();
        await bot.depositItem(/^lobster$/i, -1).catch(() => {});
        const axe = sdk.getBankItems().find(i => /axe$/i.test(i.name) && !/pickaxe/i.test(i.name));
        console.log('axe in bank:', axe?.name);
        if (axe) await bot.withdrawItem(new RegExp(`^${axe.name}$`, 'i'), 1);
        await bot.closeBank();
    }
    await sdk.dm(FROM, `sam here: waiting at Edgeville bank (chopping just north/east of it). Trade me when you arrive.`).catch(() => {});

    let lastBankLook = Date.now(), tries = 0;
    async function tryTrade() {
        const p = sdk.findNearbyPlayer(fromRe);
        if (!p) return false;
        tries++;
        console.log(`${FROM} in view at (${p.x}, ${p.z}), trade try ${tries} | coins ${coins()}`);
        const r = await bot.trade(FROM, { want: [], requestTimeout: 30_000, timeout: 60_000, retryOnBusy: true });
        console.log(`trade: ${r.success} ${r.message ?? ''} received ${r.received?.map(i => `${i.name} x${i.count}`).join(', ')} | coins ${coins()}`);
        return true;
    }

    while (coins() < AMOUNT) {
        if (mins() > MAX_MINUTES) { console.log(`gave up after ${MAX_MINUTES} min: no ${FROM} trade`); break; }
        if (await tryTrade()) { await sdk.waitForTicks(3); continue; }
        // A DM or chat from FROM, or every 2 minutes: go stand at the bank and look.
        const heard = sdk.getNewChat().some(m => fromRe.test(m.sender));
        if (heard || Date.now() - lastBankLook > 120_000) {
            lastBankLook = Date.now();
            await h.walk(BANK, 'bank look', 2);
            await sdk.waitForTicks(8);
            if (await tryTrade()) continue;
        }
        if (h.freeSlots() < 2) await bot.dropItem(/logs$/i, 'all');
        const spots = wc() >= 30 ? WILLOWS : TREES;
        const re = wc() >= 30 ? /^willow( tree)?$/i : /^tree$/i;
        let tree = sdk.findNearbyLoc(re, { reachable: true });
        if (!tree || tree.distance > 20) {
            const s = spots[Math.floor(mins()) % spots.length];
            await h.walk(s, 'trees', 3);
            tree = sdk.findNearbyLoc(re, { reachable: true });
            if (!tree) { await sdk.waitForTicks(5); continue; }
        }
        const lvl = wc();
        await bot.chopTree(tree);
        if (wc() > lvl) console.log(`woodcutting ${wc()} (${mins().toFixed(1)} min)`);
    }

    if (coins() >= AMOUNT) {
        await h.walk(BANK, 'bank', 2);
        await bot.openBank();
        await bot.depositItem(/^coins$/i, -1);
        await bot.depositItem(/logs$/i, -1).catch(() => {});
        const bankCoins = sdk.getBankItems().find(i => /^coins$/i.test(i.name))?.count;
        await bot.closeBank();
        console.log(`banked coins: bank now ${bankCoins}`);
    }
    console.log(`done: coins ${coins()}, woodcutting ${wc()}, ${mins().toFixed(1)} min`);
}, { timeout: 60 * 60_000 });
