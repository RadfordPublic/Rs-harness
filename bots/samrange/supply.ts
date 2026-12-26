import { runScript } from '../../sdk/runner';
import { geBuy, type Want } from '../shared/ge';

// samrange's GE run between druid rounds (Varrock west bank): buys sharks (food) and whatever dragon bones
// samherb has listed, then buries the bones there for Prayer (ranged tank build).
//   SHARKS=100  bun --env-file=bots/samrange/bot.env bots/samrange/supply.ts
const SHARKS = Number(process.env.SHARKS ?? 100);   // keep this many in the bank
const BONES_MAX = Number(process.env.BONES) || 'all' as const;   // leave some for another bot
const VARROCK_WEST_BANK = { x: 3185, z: 3436 };
const BONES = /^dragon bones$/i;

await runScript(async ({ bot, sdk }) => {
    const prayer = () => sdk.getSkill('Prayer')!;
    const bank = async () => {
        for (let i = 0; i < 4; i++) {
            const p = sdk.getState()!.player;
            if (Math.hypot(p.worldX - VARROCK_WEST_BANK.x, p.worldZ - VARROCK_WEST_BANK.z) <= 6) break;
            await bot.walkTo(VARROCK_WEST_BANK.x, VARROCK_WEST_BANK.z, 2, { timeout: 5 * 60_000 });
        }
        if (!(await bot.openBank()).success) throw new Error('varrock bank won\'t open');
    };

    await bank();
    for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);   // arrows and herbs too: room for notes
    const sharks = sdk.getBankItems().filter(i => /^shark$/i.test(i.name)).reduce((n, i) => n + i.count, 0);
    await bot.closeBank();
    // Prayer 99: no XP left to gain, so leave samherb's bones on the GE.
    const maxed = prayer().baseLevel >= 99;
    const wants: Want[] = maxed ? [] : [{ re: BONES, amount: BONES_MAX }];
    if (sharks < SHARKS) wants.push({ re: /^shark$/i, amount: SHARKS - sharks });
    if (wants.length) console.log('bought:', JSON.stringify(await geBuy(bot, sdk, wants)));

    await bank();
    for (const it of [...sdk.getInventory()]) await bot.depositItem(it, -1);
    const start = prayer().baseLevel;
    let buried = 0;
    for (let batch = 0; batch < 100 && prayer().baseLevel < 99; batch++) {
        if (!sdk.getState()!.bank?.isOpen) await bank();
        const b = sdk.getBankItems().find(i => BONES.test(i.name));
        if (!b) break;
        await bot.withdrawItem(b, 28);
        await bot.closeBank();
        for (const it of sdk.getInventory().filter(i => BONES.test(i.name))) {
            const opt = it.optionsWithIndex.find(o => /bury/i.test(o.text));
            if (!opt) continue;
            const xp = prayer().experience;
            await sdk.sendUseItem(it.slot, opt.opIndex);
            await sdk.waitForCondition(() => prayer().experience > xp, 4_000).catch(() => {});
            if (prayer().experience > xp) buried++;
        }
    }
    await bot.closeInterface();
    console.log(`done: buried ${buried} dragon bones, Prayer ${start} -> ${prayer().baseLevel} | sharks in bank before ${sharks}`);
}, { timeout: 40 * 60_000 });
