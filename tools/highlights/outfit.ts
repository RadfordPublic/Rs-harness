import type { BotActions } from '../../rs-sdk/sdk/actions';
import type { BotSDK } from '../../rs-sdk/sdk';

const exactly = (name: string) => new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`, 'i');
export const ok = async (what: string, r: Promise<{ success: boolean; message?: string }>) => { const { success, message } = await r; if (!success) throw new Error(`${what}: ${message}`); };

/** Puts these on, out of the pack or the bank it stands at, does `then` (which has to end at a bank) and changes back. */
export async function inOutfit(bot: BotActions, sdk: BotSDK, outfit: string[], then: () => Promise<unknown>) {
    const names = (items: { name: string }[]) => items.map(i => i.name), wearing = (n: string) => sdk.getEquipment().some(e => exactly(n).test(e.name));
    const before = names(sdk.getEquipment()), carried = names(sdk.getInventory()), fetched: string[] = [];
    if (carried.length > 27) throw new Error('needs a free inventory slot');
    try {
        for (const item of outfit) {
            if (wearing(item)) continue;
            if (!carried.some(c => exactly(item).test(c))) {
                await ok('bank', bot.openBank());
                await ok(`withdraw ${item}`, bot.withdrawItem(exactly(item), /arrow/i.test(item) ? -1 : 1));
                fetched.push(item);
                await ok('close bank', bot.closeBank());
            }
            await ok(`wear ${item}`, bot.equipItem(exactly(item)));
        }
        console.log('wearing:', names(sdk.getEquipment()).join(', '));
        await then();
    } finally {
        for (const item of before) if (!wearing(item)) await ok(`wear ${item} again`, bot.equipItem(exactly(item))).catch(e => console.log(String(e)));
        const back = fetched.filter(f => !wearing(f));
        if (back.length) {
            await ok('bank', bot.openBank());
            for (const item of back) await ok(`put back ${item}`, bot.depositItem(exactly(item))).catch(e => console.log(String(e)));
            await bot.closeBank();
        }
        console.log('wearing again:', names(sdk.getEquipment()).join(', '));
    }
}
