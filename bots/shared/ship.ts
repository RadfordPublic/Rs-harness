import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import { helpers, type Pt } from './lib';

/** Where each 30gp ship leaves from: Port Sarim and Musa Point sail to each other, and so do Ardougne and Brimhaven. */
export const DOCKS = { sarim: { x: 3027, z: 3218 }, musa: { x: 2954, z: 3149 }, brimhaven: { x: 2772, z: 3227 }, ardougne: { x: 2680, z: 3275 } } satisfies Record<string, Pt>;

/** Sails from the dock the bot is standing at. It lands on deck, a gangplank from the shore. */
export async function sail(bot: BotActions, sdk: BotSDK, from: Pt) {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!, away = () => Math.hypot(me().worldX - from.x, me().worldZ - from.z) > 40;
    await h.talk(/^(captain (tobias|barnaby)|seaman .*|customs officer)$/i, [/yes please/i, /can i journey on this ship/i, /search away/i, /^ok\.?$/i]);
    await sdk.waitForCondition(away, 30_000).catch(() => {});
    await h.chat();
    for (let i = 0; i < 3 && me().level > 0; i++) {
        const plank = (await sdk.scanNearbyLocs(6)).find(l => /gangplank/i.test(l.name));
        if (plank) await bot.interactLoc(plank, 1);
        await sdk.waitForCondition(s => s.player!.level === 0, 6_000).catch(() => {});
    }
    if (!away() || me().level > 0) throw new Error(`stuck: the ship left ${me().name} at ${h.pos()}`);
}
