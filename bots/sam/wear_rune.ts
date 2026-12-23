import { runScript } from '../../sdk/runner';
import { helpers } from './lib';

// After a death: put the banked rune platebody + platelegs back on (bank where sam stands, or Edgeville).
//   bun --env-file=bots/sam/bot.env bots/sam/wear_rune.ts
const WEAR = [/^rune platebody$/i, /^rune platelegs$/i];

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    if (!(await bot.openBank()).success) {
        for (let i = 0; i < 4 && !(await h.walk({ x: 3094, z: 3491 }, 'edgeville bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank at ${h.pos()}`);
    }
    for (const re of WEAR) {
        if (sdk.getEquipment().some(e => re.test(e.name))) continue;
        await bot.withdrawItem(re, 1).catch(() => {});
    }
    await bot.closeBank();
    for (const re of WEAR) if (h.has(re)) console.log(`equip ${re.source}:`, (await bot.equipItem(re)).success);
    console.log('worn:', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 10 * 60_000 });
