import { runScript } from '../../sdk/runner';
import type { BotSDK } from '../../sdk';
import { helpers, type Pt } from './lib';

// A duel between two of our own bots with nothing staked, to get into the Duel Arena's obstacle ring (a clue is buried there).
// Both sides run this at once; bots/sam/clue.ts uses the same functions for sam's side.
//   . bots/shared/busy.sh; MATE=sam bun --env-file=bots/samherb/bot.env bots/shared/duel.ts          the partner: stands still until the other one forfeits
//   . bots/shared/busy.sh; MATE=samherb HOST=1 bun --env-file=bots/sam/bot.env bots/shared/duel.ts   the rehearsal: in, to the spot, forfeit
export const LOBBY: Pt = { x: 3366, z: 3272 }, SPOT: Pt = { x: 3374, z: 3250 };
const SELECT = 6575, OBSTACLES = 6732, ACCEPT = 6674, CONFIRM = 6412, CONFIRM_ACCEPT = 6520;   // duel_select_type, duel_confirm
/** The first obstacle ring, where the server puts a duel unless 24 players are in it. */
export const inRing = (p: Pt) => p.x >= 3364 && p.x <= 3388 && p.z >= 3244 && p.z <= 3258;

/** The ring's two ways out. A scan doesn't list them, but a click on the exact tile works. */
export const TRAPDOOR = 3203, EXITS = [{ x: 3364, z: 3251, beside: 3365 }, { x: 3388, z: 3251, beside: 3387 }];

const here = (sdk: BotSDK): Pt => ({ x: sdk.getState()!.player!.worldX, z: sdk.getState()!.player!.worldZ });

/** From the lobby into the ring. No bot.* calls in here: they shut the duel screens. Never stakes anything. `host` picks the obstacles. */
export async function startDuel(sdk: BotSDK, mate: string, host: boolean, minutes = 8) {
    const end = Date.now() + minutes * 60_000, start = here(sdk);
    const screen = () => { const i = sdk.getState()!.interface; return i.isOpen ? i.interfaceId : 0; };
    let picked = false;
    while (Date.now() < end) {
        const at = here(sdk);
        if (inRing(at)) { console.log(`in the ring: ${at.x},${at.z}`); await sdk.waitForTicks(18); return; }   // the countdown
        if (Math.hypot(at.x - start.x, at.z - start.z) > 40) throw new Error(`the duel is in another ring: ${at.x},${at.z}`);
        const s = screen();
        if (s === SELECT && host && !picked) { await sdk.sendClickComponent(OBSTACLES); picked = true; }
        else if (s === SELECT) await sdk.sendClickComponent(ACCEPT);
        else if (s === CONFIRM) await sdk.sendClickComponent(CONFIRM_ACCEPT);
        else {
            picked = false;
            const p = sdk.getNearbyPlayers().find(p => p.name.toLowerCase() === mate.toLowerCase());
            if (p) await sdk.sendInteractPlayer(p.index, 1);   // Challenge; the screens open once both have
            await sdk.waitForTicks(host ? 3 : 5);
        }
        await sdk.waitForTicks(3);
    }
    throw new Error(`no duel with ${mate}: ${sdk.getState()!.gameMessages.slice(-3).map(m => m.text).join(' | ')}`);
}

/** Out by a trapdoor, back in the lobby with everything still in the pack. */
export async function forfeit(sdk: BotSDK, h: ReturnType<typeof helpers>) {
    for (let i = 0; i < 6 && inRing(here(sdk)); i++) {
        const exit = EXITS[i % 2]!;
        await h.walk({ x: exit.beside, z: exit.z }, 'the trapdoor', 1);
        await sdk.sendInteractLoc(exit.x, exit.z, TRAPDOOR, 1);
        await sdk.waitForCondition(s => s.dialog.isOpen, 12_000).catch(() => {});
        await h.chat([/^yes$/i]);
        await sdk.waitForCondition(() => !inRing(here(sdk)), 6_000).catch(() => {});
    }
    if (inRing(here(sdk))) throw new Error(`stuck in the ring at ${h.pos()}`);
    await sdk.waitForTicks(2);
    console.log(`forfeited: ${h.pos()}`);
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), mate = process.env.MATE!, host = !!process.env.HOST;
    if (!h.has(/^coins$/i)) {   // the Al Kharid gate
        const o = await bot.openBank(); if (!o.success) throw new Error(o.message);
        await bot.withdrawItem(/^coins$/i, 100); await bot.closeBank();
    }
    for (let i = 0; i < 12 && Math.hypot(here(sdk).x - LOBBY.x, here(sdk).z - LOBBY.z) > 3; i++) await h.walk(LOBBY, 'the arena lobby', 2);
    await startDuel(sdk, mate, host, 15);
    if (host) {
        for (let i = 0; i < 4 && (here(sdk).x !== SPOT.x || here(sdk).z !== SPOT.z); i++) await h.walk(SPOT, 'the spot', 0);
        await forfeit(sdk, h);
    } else {
        await sdk.waitForCondition(() => !inRing(here(sdk)), 6 * 60_000);
        await sdk.waitForTicks(3); await bot.closeInterface();   // the winner's screen
    }
    console.log(`done: duel over at ${h.pos()}`);
    await h.walk({ x: 3253, z: 3421 }, 'Varrock bank', 4);   // the gate back costs 10 coins, so before they get banked
}, { timeout: 25 * 60_000 });
