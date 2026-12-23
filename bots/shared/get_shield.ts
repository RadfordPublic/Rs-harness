import { runScript } from '../../sdk/runner';
// Free anti-dragon shield from Duke Horacio (Lumbridge castle, first floor), then rearm at Draynor.
await runScript(async ({ bot, sdk }) => {
    const inv = () => sdk.getInventory().map(i => i.name).join(', ');
    if (!sdk.getInventory().some(i => /anti-dragon/i.test(i.name))) {
        console.log('walk', (await bot.walkTo(3206, 3209, 2)).message);
        const stairs = (await sdk.scanNearbyLocs(8)).find(l => /staircase/i.test(l.name) && l.optionsWithIndex.some(o => /climb-up/i.test(o.text)));
        if (stairs && sdk.getState()!.player.level === 0) await bot.interactLoc(stairs, /climb-up/i);
        await sdk.waitForCondition(s => s.player.level === 1, 8000).catch(() => {});
        console.log('level', sdk.getState()!.player.level, sdk.getState()!.player.worldX, sdk.getState()!.player.worldZ);
        console.log('walk duke', (await bot.walkTo(3210, 3220, 3)).message);
        await sdk.waitForTicks(3);
        const duke = sdk.findNearbyNpc(/duke/i);
        if (!duke) { console.log('no duke', sdk.getNearbyNpcs().map(n => n.name).join(',')); return; }
        await bot.talkTo(duke);
        for (let i = 0; i < 12; i++) {
            const d = sdk.getDialog();
            if (!d?.isOpen) { await sdk.waitForTicks(2); if (!sdk.getDialog()?.isOpen) break; continue; }
            if (d.options.some(o => /shield/i.test(o.text))) await sdk.clickDialogByText(/shield/i);
            else await sdk.sendClickDialog(0);
            await sdk.waitForTicks(2);
        }
        console.log('inv:', inv());
        const down = (await sdk.scanNearbyLocs(10)).find(l => /staircase/i.test(l.name) && l.optionsWithIndex.some(o => /climb-down/i.test(o.text)));
        if (down) await bot.interactLoc(down, /climb-down/i);
        await sdk.waitForCondition(s => s.player.level === 0, 8000).catch(() => {});
    }
    console.log('walk draynor', (await bot.walkTo(3092, 3244, 2)).message);
    await bot.openBank();
    for (const [re, n] of [[/^adamant full helm$/i, 1], [/^shark$/i, 20], [/^rune full helm$/i, 1], [/^jail key$/i, 1]] as const) {
        const it = sdk.getBankItems().find(i => re.test(i.name)); if (it) await bot.withdrawItem(it, n);
    }
    await bot.closeBank();
    for (const re of [/^(anti-dragon|dragonfire) shield$/i, /^adamant full helm$/i, /^dragon longsword$/i, /^rune platebody$/i, /^rune platelegs$/i]) {
        const it = sdk.findInventoryItem(re); if (it) await bot.equipItem(it);
    }
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '), '| inv:', inv());
}, { timeout: 10 * 60_000 });
