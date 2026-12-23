import { runScript } from '../../sdk/runner';

// Crash fallback: a loop runs this when its round fails, so the bot isn't left standing among dragons.
// Eats while it walks to safety, then stops. Run from rs-sdk/ (any bot):
//   bun --env-file=bots/<bot>/bot.env bots/shared/flee.ts
//   KBD lair -> lever -> ladder -> Wilderness -> Edgeville bank. Taverley Dungeon -> up the ladder by the entrance.
const FOOD = /^(shark|swordfish|lobster|tuna|monkfish|bass|salmon|trout)$/i;
const EDGE_BANK = { x: 3094, z: 3491 };
const TAVERLEY_LADDER = { x: 2884, z: 9797 };
const KBD_LEVER = { x: 2717, z: 9803 }, KBD_LADDER = { x: 3069, z: 10255 };

await runScript(async ({ bot, sdk }) => {
    const me = () => sdk.getState()!.player;
    const eat = async () => {
        const hp = sdk.getSkill('Hitpoints');
        if (hp && hp.level < hp.baseLevel * 0.6 && sdk.findInventoryItem(FOOD)) await bot.eatFood(FOOD);
    };
    await bot.closeInterface().catch(() => {});
    const { worldX: x0, worldZ: z0 } = me();
    if (!(x0 >= 2690 && x0 <= 2750 && z0 >= 9790 && z0 <= 9850)) await eat();   // in the KBD lair: run first
    const { worldX: x, worldZ: z } = me();
    if (me().isDead) { console.log('flee: dead already'); return; }
    const near = (t: { x: number; z: number }, d: number) => Math.hypot(me().worldX - t.x, me().worldZ - t.z) <= d;
    const use = async (name: RegExp, op: RegExp, done: () => boolean) => {
        for (let i = 0; i < 4 && !done(); i++) {
            const loc = (await sdk.scanNearbyLocs(8)).filter(l => name.test(l.name) && l.optionsWithIndex.some(o => op.test(o.text)))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!loc) break;
            await bot.interactLoc(loc, op);
            await sdk.waitForCondition(done, 10_000).catch(() => {});
        }
    };
    const inLair = () => me().worldX >= 2690 && me().worldX <= 2750 && me().worldZ >= 9790 && me().worldZ <= 9850;
    const inKbdDungeon = () => me().worldZ > 10200 && me().worldZ < 10300 && me().worldX > 3000 && me().worldX < 3080;
    if (inLair()) {   // King Black Dragon lair: lever at the south end, keep protect from melee on while the KBD follows
        for (let i = 0; i < 8 && !near(KBD_LEVER, 2); i++) {   // no eating here: keep moving until out of the lair
            if (sdk.getSkill('Prayer')!.level > 0 && !sdk.isPrayerActive('protect_from_melee')) await sdk.sendTogglePrayer('protect_from_melee');
            await bot.walkTo(KBD_LEVER.x, KBD_LEVER.z, 1);
        }
        await use(/^lever$/i, /pull/i, inKbdDungeon);
    }
    if (inKbdDungeon()) {
        if (sdk.isPrayerActive('protect_from_melee')) await sdk.sendTogglePrayer('protect_from_melee');
        await bot.walkTo(KBD_LADDER.x, KBD_LADDER.z, 2);
        await use(/ladder/i, /climb[- ]up/i, () => me().worldZ < 4000);
    }
    if (me().worldZ >= 3520 && me().worldZ < 4000) {   // Wilderness: south in short legs so food goes in between
        for (let i = 0; i < 20 && me().worldZ >= 3520; i++) {
            await eat();
            await bot.walkTo(EDGE_BANK.x, Math.max(EDGE_BANK.z, me().worldZ - 25), 4);
        }
        await bot.walkTo(EDGE_BANK.x, EDGE_BANK.z, 4);
    } else if (z > 9700 && z < 9900 && x > 2800 && x < 2960) {   // Taverley Dungeon
        for (let i = 0; i < 10 && Math.hypot(me().worldX - TAVERLEY_LADDER.x, me().worldZ - TAVERLEY_LADDER.z) > 3; i++) {
            await eat();
            await bot.walkTo(TAVERLEY_LADDER.x, TAVERLEY_LADDER.z, 2);
        }
        const ladder = sdk.findNearbyLoc(/^ladder$/i, { withOption: /climb-up/i });
        if (ladder) await bot.interactLoc(ladder, /climb-up/i);
        await sdk.waitForTicks(3);
    }
    console.log(`flee: now (${me().worldX}, ${me().worldZ}) hp ${sdk.getSkill('Hitpoints')?.level}`);
}, { timeout: 15 * 60_000 });
