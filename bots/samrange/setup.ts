import { runScript } from '../../sdk/runner';

// One-off: get off the tutorial and show what samrange starts with.
//   bun --env-file=bots/samrange/bot.env bots/samrange/setup.ts
await runScript(async ({ bot, sdk }) => {
    const p = sdk.getState()!.player;
    console.log(`at (${p.worldX}, ${p.worldZ})`);
    console.log('tutorial:', (await bot.skipTutorial()).message);
    const q = sdk.getState()!.player;
    console.log(`now (${q.worldX}, ${q.worldZ}) | inv: ${sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', ')}`);
}, { timeout: 5 * 60_000 });
