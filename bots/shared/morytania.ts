import type { BotSDK } from '../../sdk';
import type { BotActions } from '../../sdk/actions';
import { helpers } from './lib';

// The way under the River Salve (needs Priest in Peril): the mausoleum by the temple, two gates, then Drezel's holy barrier.
export function morytania(bot: BotActions, sdk: BotSDK) {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!;
    const below = () => me().worldZ > 9870 && me().worldZ < 9920 && me().worldX > 3390 && me().worldX < 3450;
    /** East of the river. The mausoleum and the temple are still on the west side. */
    const there = () => me().worldZ < 6400 && me().worldX > (me().worldZ < 3503 ? 3419 : 3408) && me().worldZ > 3400 && me().worldZ < 3600;

    // The north gate (3405, 9895) and the one to Drezel's room (3431, 9897).
    async function gate(x: number, z: number, way: 'down' | 'up' | 'in' | 'out') {
        const past = { down: () => me().worldZ < z, up: () => me().worldZ >= z, in: () => me().worldX > x, out: () => me().worldX <= x }[way];
        for (let i = 0; i < 6 && !past(); i++) {
            const from = { down: { x, z: z + 1 }, up: { x, z: z - 1 }, in: { x, z }, out: { x: x + 1, z } }[way];
            await bot.walkTo(from.x, from.z, 1);
            const g = (await sdk.scanNearbyLocs(20)).find(l => /^gate$/i.test(l.name) && Math.abs(l.x - x) <= 1 && Math.abs(l.z - z) <= 1);
            if (g) await bot.interactLoc(g, /open/i);
            await sdk.waitForCondition(past, 4_000).catch(() => {});
            if (!past()) await bot.walkTo(way === 'in' ? x + 2 : way === 'out' ? x - 1 : x, way === 'down' ? z - 2 : way === 'up' ? z + 2 : z, 0);
        }
        if (!past()) throw new Error(`stuck: gate ${way} at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
    }
    // Clicks a named thing near (x, z) until `ok`. A closed trapdoor takes two goes: open, then climb.
    async function use(name: RegExp, x: number, z: number, option: RegExp, ok: () => boolean) {
        for (let i = 0; i < 6 && !ok(); i++) {
            await bot.walkTo(x, z, 2);
            const l = (await sdk.scanNearbyLocs(8)).filter(l => name.test(l.name)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
            if (l) await bot.interactLoc(l, option);
            await sdk.waitForCondition(ok, 6_000).catch(() => {});
            await h.chat();
        }
        if (!ok()) throw new Error(`stuck: ${name} at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
    }

    /** Goes to the far side of the river, or back out to the mausoleum's front door. Works from below too. */
    async function cross(east: boolean) {
        if (east ? there() : !there() && !below()) return;
        if (!below()) {
            const door = east ? { x: 3405, z: 3507 } : { x: 3422, z: 3485 };
            for (let i = 0; i < 12 && Math.hypot(me().worldX - door.x, me().worldZ - door.z) > 4; i++) await bot.walkTo(door.x, door.z, 2);
            await use(/^trapdoor$/i, door.x, door.z, /open|climb-down/i, below);
        }
        if (east) {
            if (me().worldZ >= 9895 && me().worldX < 3420) await gate(3405, 9895, 'down');
            if (me().worldX <= 3431) await gate(3431, 9897, 'in');
            await use(/^holy barrier$/i, 3440, 9887, /pass-through/i, there);
        } else {
            if (me().worldX > 3431) await gate(3431, 9897, 'out');
            if (me().worldZ < 9895 || me().worldX > 3410) await gate(3405, 9895, 'up');
            await use(/^ladder$/i, 3405, 9906, /climb-up/i, () => !below());
        }
        await sdk.waitForTicks(2);
    }
    /** Makes the rotting logs in the swamp bloom, and picks until he holds `n` mushrooms. They wither after 15 seconds. */
    async function mushrooms(n: number, item: number, op: number) {
        const fungi = () => sdk.getInventory().filter(i => i.id === 2970).length, prayer = () => sdk.getSkill('Prayer')!.level;   // the blessed sickle takes up to 6 points a go
        const spot = () => bot.walkTo(3413, 3360, 0), ripe = async () => (await sdk.scanNearbyLocs(4)).filter(l => l.id === 3509).sort((a, b) => a.distance - b.distance)[0];
        await h.walk({ x: 3413, z: 3360 }, 'the rotting logs', 0);
        for (let i = 0; i < 25 && fungi() < n; i++) {
            for (let r; (r = sdk.getInventory().find(x => x.id === 2959));) { await sdk.sendDropItem(r.slot); await sdk.waitForTicks(2); }   // the ghasts rot his food, and that fills the pack
            let l = await ripe();
            if (!l) {
                await spot(); const s = sdk.getInventory().find(x => x.id === item), pot = sdk.findInventoryItem(/^prayer potion/i);
                if (!s) throw new Error(`nothing to make the logs bloom with: ${h.messages().slice(-2).join(' ')}`);
                if (item === 2963 && prayer() < 6 && pot) { await sdk.sendUseItem(pot.slot, 1); await sdk.waitForTicks(3); }
                await sdk.sendUseItem(s.slot, op); await sdk.waitForTicks(4); l = await ripe();
            }
            if (l) { const had = fungi(); await sdk.sendInteractLoc(l.x, l.z, l.id, 2); await sdk.waitForCondition(() => fungi() > had, 5_000).catch(() => {}); }
        }
        if (fungi() < n) throw new Error(`only ${fungi()} mushrooms: ${h.messages().slice(-2).join(' ')}`);
    }
    return { gate, cross, there, below, mushrooms };
}
