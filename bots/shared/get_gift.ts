import { runScript } from '../../sdk/runner';

// Waits at Edgeville bank and takes sam's gift (sam runs: STEP=give TO=samherb bots/sam/spare_shields.ts),
// then wears whatever EQUIP names (comma-separated item names).
//   FROM=sam EQUIP="Dragonfire shield" bun --env-file=bots/<bot>/bot.env bots/shared/get_gift.ts
const EDGE_BANK = { x: 3094, z: 3491 };
const FROM = process.env.FROM ?? 'sam';   // who is handing it over
const EQUIP = (process.env.EQUIP ?? 'Dragonfire shield,Rune longsword').split(',').map(n => new RegExp(`^${n.trim()}$`, 'i'));

await runScript(async ({ bot, sdk }) => {
    const me = () => sdk.getState()!.player;
    for (let i = 0; i < 8 && Math.hypot(me().worldX - EDGE_BANK.x, me().worldZ - EDGE_BANK.z) > 4; i++)
        await bot.walkTo(EDGE_BANK.x, EDGE_BANK.z, 3, { timeout: 15 * 60_000 });
    const until = Date.now() + 60 * 60_000;
    while (Date.now() < until) {
        if (!sdk.findNearbyPlayer(new RegExp(`^${FROM}$`, 'i'))) { await sdk.waitForTicks(10); continue; }
        const t = await bot.trade(FROM, { want: [], requestTimeout: 60_000, timeout: 90_000, retryOnBusy: true });
        console.log(`trade: ${t.success} ${t.message ?? ''}`);
        if (t.success) break;
        await sdk.waitForTicks(5);
    }
    console.log(`inv: ${sdk.getInventory().map(i => `${i.name}x${i.count}`).join(', ')}`);
    for (const re of EQUIP) if (sdk.findInventoryItem(re)) console.log(`equip ${re}:`, (await bot.equipItem(re)).success);
}, { timeout: 70 * 60_000 });
