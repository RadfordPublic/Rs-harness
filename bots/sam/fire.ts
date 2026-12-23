import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../samwood/lib';

// sam Firemaking at Seers': chop the best log Firemaking allows, burn the whole load in a line, repeat to LEVEL.
const LEVEL = Number(process.env.LEVEL ?? 99);
const SEERS_BANK = { x: 2725, z: 3491 };
const KEEP = /^(tinderbox|steel axe|rune axe|knife|staff of fire|nature rune)$/i;
const TREES: { min: number; trees: RegExp; spot: Pt }[] = [
    { min: 60, trees: /^yew( tree)?$/i, spot: { x: 2709, z: 3461 } },
    { min: 45, trees: /^maple( tree)?$/i, spot: { x: 2727, z: 3499 } },
    { min: 30, trees: /^willow( tree)?$/i, spot: { x: 2711, z: 3507 } },
    { min: 15, trees: /^oak( tree)?$/i, spot: { x: 2727, z: 3484 } },
    { min: 1, trees: /^tree$/i, spot: { x: 2727, z: 3484 } },
];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const lvl = () => sdk.getSkill('Firemaking')?.baseLevel ?? 1;
    const me = () => sdk.getState()!.player;
    const logs = () => sdk.getInventory().filter(i => /logs$/i.test(i.name));
    const stop = () => require('fs').existsSync('bots/sam/STOP');

    if (!sdk.findInventoryItem(/^tinderbox$/i) || sdk.getInventory().some(i => !KEEP.test(i.name) && !/logs$/i.test(i.name))) {
        await h.walk(SEERS_BANK, "Seers' bank");
        const r = await bot.openBank();
        if (!r.success) throw new Error(`bank: ${r.message}`);
        for (const it of sdk.getInventory().filter(i => !KEEP.test(i.name))) await bot.depositItem(it, -1);
        if (!sdk.findInventoryItem(/^tinderbox$/i)) {
            const t = sdk.getBankItems().find(i => /^tinderbox$/i.test(i.name));
            if (!t) throw new Error('no tinderbox in bank');
            await bot.withdrawItem(t.slot, 1);
            await sdk.waitForTicks(2);
        }
        await bot.closeBank();
    }
    if (!sdk.findInventoryItem(/axe$/i)) throw new Error('no axe');
    const start = sdk.getSkill('Firemaking')!.experience;
    console.log(`start: firemaking ${lvl()}`);
    let loads = 0;
    while (lvl() < LEVEL && !stop()) {
        const t = TREES.find(t => lvl() >= t.min)!;
        // chop a load
        while (sdk.getInventory().length < 28) {
            const tree = sdk.findNearbyLoc(t.trees, { reachable: true } as any);
            if (!tree) { await h.walk(t.spot, `${t.trees.source} trees`); await sdk.waitForTicks(3); if (!sdk.findNearbyLoc(t.trees)) await sdk.waitForTicks(10); continue; }
            const r = await bot.chopTree(tree);
            if (!r.success) await sdk.waitForTicks(2);
        }
        // burn it, stepping to a fresh row when a tile won't take a fire
        let fails = 0, row = 0;
        while (logs().length && fails < 6) {
            const r = await bot.burnLogs(logs()[0]);
            if (r.success) { fails = 0; continue; }
            fails++;
            const p = me();
            await sdk.sendWalk(p.worldX + 6, p.worldZ + (++row % 2 ? 1 : -2));
            await sdk.waitForTicks(5);
        }
        loads++;
        console.log(`load ${loads}: firemaking ${lvl()} (+${sdk.getSkill('Firemaking')!.experience - start} xp), ${logs().length} logs left`);
        for (const l of logs()) await sdk.sendDropItem(l.slot);
    }
    console.log(`done: firemaking ${lvl()}`);
}, { timeout: 12 * 60 * 60_000 });
