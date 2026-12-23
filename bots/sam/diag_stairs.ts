import { runScript } from '../../sdk/runner';
await runScript(async ({ bot, sdk }) => {
    for (const [x, z] of [[3190, 3356], [3188, 3358], [3190, 3354], [3189, 3353], [3187, 3357]]) {
        const w = await bot.walkTo(x, z, 0);
        const p0 = sdk.getState()!.player;
        const s = (await sdk.scanNearbyLocs(6)).find(l => /stair/i.test(l.name))!;
        const r = await bot.interactLoc(s, /climb/i);
        await sdk.waitForTicks(4);
        const p = sdk.getState()!.player;
        console.log(`from ${x},${z} walk ${w.success} at ${p0.worldX},${p0.worldZ}: ${r.success} ${r.message} -> ${p.worldX},${p.worldZ} L${p.level}`);
        if (p.level > 0) break;
    }
});
