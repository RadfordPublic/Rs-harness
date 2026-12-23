import { runScript } from '../../sdk/runner';

// Scratch diagnostic: what's around, and is it reachable.
await runScript(async ({ sdk }) => {
    const p = sdk.getState()!.player;
    console.log(`at (${p.worldX}, ${p.worldZ}, L${p.level})`);
    const locs = await sdk.scanNearbyLocs(8);
    console.log(locs.filter(l => l.optionsWithIndex.length).map(l => `${l.name}@${l.x},${l.z} r${l.reachable} [${l.optionsWithIndex.map(o => o.text)}]`).join('\n'));
    console.log(sdk.getNearbyNpcs().map(n => `${n.name}@${n.x},${n.z} r${n.reachable}`).join(', '));
    console.log(sdk.getState()!.gameMessages.slice(-5).map(m => m.text));
}, { timeout: 30_000 });
