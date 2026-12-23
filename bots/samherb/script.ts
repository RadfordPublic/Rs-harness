import { runScript } from '../../sdk/runner';

// Skips the tutorial, then prints position, skills and inventory.
await runScript(async ({ bot, sdk }) => {
    const r = await bot.skipTutorial();
    console.log('skipTutorial:', JSON.stringify(r));
    const p = sdk.getState()!.player;
    console.log(`at (${p.worldX}, ${p.worldZ}, L${p.level})`);
    console.log('inv:', sdk.getInventory().map(i => `${i.name}${i.count > 1 ? ' x' + i.count : ''}`).join(', '));
}, { timeout: 120_000 });
