import type { BotSDK } from '../../sdk';
import type { Pt } from './lib';
import type { questing } from './quest';

const LOG = 2332, CLIMB = 2231, WEST = { x: 2906, z: 3049 }, EAST = { x: 2910, z: 3049 }, ROCKS = { x: 2795, z: 2979 }, ISLE = { x: 2791, z: 2979 };

/** The two places in the south of Karamja that no path leads across: the river, and the rocks to Cairn Isle. */
export function karamja(sdk: BotSDK, q: ReturnType<typeof questing>) {
    const { h, me, go, use } = q;
    const east = () => me().worldX >= 2909, onIsle = () => me().worldZ < 3000 && me().worldX < 2792;
    /** Over the slippery log, either way; a fall washes him ashore and he tries again. */
    async function river(toEast: boolean) {
        for (let i = 0; i < 8 && east() !== toEast; i++) {
            await q.eat();
            await go(toEast ? WEST : EAST, 'the log', 1);
            await sdk.sendInteractLoc(toEast ? 2907 : 2909, 3049, LOG, 1);   // part of a bridge, so no scan lists it
            await sdk.waitForCondition(() => east() === toEast, 12_000).catch(() => {}); await h.chat();
        }
        if (east() !== toEast) throw new Error(`could not cross the river at ${h.pos()}`);
    }
    async function rocks(toIsle: boolean) {
        for (let i = 0; i < 8 && onIsle() !== toIsle; i++) {
            await q.eat(); await go(toIsle ? ROCKS : ISLE, 'the climbing rocks', 1);
            await use(CLIMB, 'the climbing rocks', () => onIsle() === toIsle).catch(() => {});
        }
        if (onIsle() !== toIsle) throw new Error(`could not climb the rocks at ${h.pos()}`);
    }
    /** To a spot on Cairn Isle. Its bridge throws people in the water, so it takes a few tries. */
    async function isle(t: Pt, what: string, d = 1) {
        if (!onIsle()) { await go(ROCKS, 'the climbing rocks', 1); await rocks(true); }
        for (let i = 0; i < 6 && !q.near(t, d + 1); i++) { await q.eat(); await go(t, what, d).catch(e => { if (i === 5) throw e; }); }
    }
    return { east, onIsle, river, rocks, isle };
}
