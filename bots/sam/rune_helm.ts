import { runScript } from '../../sdk/runner';
import { helpers } from '../test1/lib';
// One-off: smith a rune full helm from sam's looted runite bars at the Varrock west anvil, wear it and an amulet of strength.
const VARROCK_BANK = { x: 3185, z: 3436 };
const ANVIL = { x: 3189, z: 3424 };
const STORE = { x: 3216, z: 3415 };   // Varrock general store, for a hammer if the bank has none
const HELM = /^rune full helm$/i, AMULET = /^amulet of strength$/i, BAR = /^runite bar$/i, HAMMER = /^hammer$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const worn = (re: RegExp) => sdk.getEquipment().some(e => re.test(e.name));
    console.log('walk bank:', await h.walk(VARROCK_BANK, 'varrock west bank'));
    if (!(await bot.openBank()).success) { console.log('openBank failed'); return; }
    for (const n of [...new Set(sdk.getInventory().map(i => i.name))]) await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
    console.log('bank:', sdk.getBankItems().filter(i => /runite bar|hammer|amulet|full helm|coins/i.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
    for (const [re, n] of [[BAR, 2], [HAMMER, 1], [AMULET, 1], [HELM, 1]] as const)
        if (sdk.getBankItems().some(i => re.test(i.name))) await bot.withdrawItem(re, n);
    if (!h.has(HAMMER)) await bot.withdrawItem(/^coins$/i, 200);
    await bot.closeBank();

    if (h.has(AMULET)) console.log('amulet:', (await bot.equipItem(AMULET)).success);
    if (!h.has(HELM) && !h.has(HAMMER)) {
        await h.walk(STORE, 'general store', 3);
        if ((await bot.openShop(/shop ?keeper|assistant/i)).success) { console.log('hammer:', (await bot.buyFromShop(HAMMER, 1)).success); await bot.closeShop(); }
    }
    if (!h.has(HELM) && h.count(BAR) >= 2 && h.has(HAMMER)) {
        await h.walk(ANVIL, 'varrock anvil', 2);
        for (let i = 0; i < 4 && !h.has(HELM); i++) {
            const r = await bot.smithAtAnvil('rune full helm');
            console.log('smith:', r.success, r.message);
            if (!r.success) { await bot.dismissBlockingUI(); await sdk.waitForTicks(3); }
        }
    }
    if (h.has(HELM)) console.log('helm:', (await bot.equipItem(HELM)).success);
    await h.walk(VARROCK_BANK, 'varrock west bank');
    if ((await bot.openBank()).success) {
        for (const n of [...new Set(sdk.getInventory().map(i => i.name))]) await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
        await bot.closeBank();
    }
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '), '| rune helm', worn(HELM), '| amulet', worn(AMULET));
}, { timeout: 10 * 60_000 });
