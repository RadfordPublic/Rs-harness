import { runScript } from '../../sdk/runner';
import { helpers } from './lib';

// Put the banked rune platebody + platelegs on, or whatever WEAR names (WEAR='Rune kiteshield,Coif') (bank where the bot stands, or Edgeville). Any bot; after a death or a gift.
//   bun --env-file=bots/<bot>/bot.env bots/shared/wear_rune.ts
const WEAR = (process.env.WEAR ?? 'Rune platebody,Rune platelegs').split(',').map(n => new RegExp(`^${n.trim()}$`, 'i'));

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
