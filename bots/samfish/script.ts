import { runScript } from '../../sdk/runner';

// One-off: skip the tutorial and print where we land.
await runScript(async ({ bot, sdk }) => {
    console.log(await bot.skipTutorial());
    const p = sdk.getState()!.player;
    console.log(`at ${p.worldX},${p.worldZ} L${p.level}`, sdk.getInventory().map(i => `${i.name}x${i.count}`).join(', '));
}, { timeout: 110_000 });
