import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Elemental Workshop, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/elemental_workshop.ts
const JOURNAL = 7459;
const ITEM = { book: 2886, key: 2887, bowl: 2888, lava: 2889, ore: 2892, bar: 2893, knife: 946, needle: 1733, thread: 1734, leather: 1741, hammer: 2347, pickaxe: 1275, coal: 453, shark: 385, law: 563, air: 556 };
const LOC = { bookcase: 3389, wall: 3391, stairs: 3415, bowlBox: 3394, needleBox: 3395, leatherBox: 3397, workbench: 3402, rock: 3403, valve1: 3404, valve2: 3405, waterLever: 3406, airLever: 3409, bellows: 3410, furnace: 3413, trough: 3414 };
const ROCK_ELEMENTAL = 1023;
export const AT = {
    seers: { x: 2726, z: 3491 }, bookcase: { x: 2715, z: 3481 }, wall: { x: 2709, z: 3494 }, stairs: { x: 2716, z: 9888 }, bowlBox: { x: 2718, z: 9893 }, needleBox: { x: 2701, z: 9887 }, leatherBox: { x: 2724, z: 9893 },
    valve1: { x: 2726, z: 9907 }, valve2: { x: 2713, z: 9907 }, waterLever: { x: 2722, z: 9905 }, bellows: { x: 2733, z: 9884 }, airLever: { x: 2734, z: 9888 }, trough: { x: 2714, z: 9873 }, furnace: { x: 2724, z: 9877 }, workbench: { x: 2717, z: 9890 }, rocks: { x: 2697, z: 9902 },
};
export type Step = 'book' | 'slash' | 'enter' | 'water' | 'bellows' | 'lava' | 'shield';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/lots to do here|All I need to do now is make the shield/i.test(text))
        return !/get the waterwheel/i.test(text) ? 'water' : !/bellows in the eastern air area are now fixed/i.test(text) ? 'bellows' : !/lit the furnace/i.test(text) ? 'lava' : 'shield';
    if (/found a key hidden/i.test(text)) return 'enter';
    if (/tells of magic ore/i.test(text)) return 'slash';
    if (/I can start this quest/i.test(text)) return 'book';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, held, slot, go, use, tele } = q;
    const inside = () => me().worldZ > 9800, count = (id: number) => sdk.getInventory().filter(i => i.id === id).length;
    const said = (re: RegExp) => h.messages().slice(-4).some(m => re.test(m));
    /** One click, and what the game says to it. */
    async function pull(id: number) {
        const l = (await sdk.scanNearbyLocs(8)).filter(l => l.id === id).sort((a, b) => a.distance - b.distance)[0];
        if (l) await sdk.sendInteractLoc(l.x, l.z, id, 1);
        await sdk.waitForTicks(6);
    }
    async function pack() {
        if (inside()) return;
        await tele('camelot');
        await q.pack(AT.seers, [[ITEM.law, 2], [ITEM.air, 10], [ITEM.knife, 1], [ITEM.thread, 1], [ITEM.hammer, 1], [ITEM.pickaxe, 1], [ITEM.coal, 8], [ITEM.shark, 5]], [ITEM.book, ITEM.key, ITEM.needle, ITEM.leather, ITEM.bowl, ITEM.lava, ITEM.ore, ITEM.bar]);
        await q.dress();
    }
    async function book() { if (!held(ITEM.book)) { await go(AT.bookcase, 'the bookcase', 1); await use(LOC.bookcase, 'the bookcase', () => held(ITEM.book)); } }
    async function key() { await book(); if (!held(ITEM.key)) await q.mix(ITEM.knife, ITEM.book, ITEM.key); }
    async function enter() {
        if (inside()) return;
        await pack(); await key();
        await go(AT.wall, 'the odd wall', 0); await use(LOC.wall, 'the odd wall', () => me().worldZ >= 3495, [], ITEM.key);
        await use(LOC.stairs, 'the hidden stairs', inside);
    }
    async function box(id: number, item: number, at: { x: number; z: number }) { if (!held(item)) { await go(at, 'the box', 1); await use(id, 'the box', () => held(item)); } }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        async book() { await pack(); await book(); await sdk.sendUseItem(slot(ITEM.book)!.slot, 1); await sdk.waitForTicks(3); },
        async slash() { await pack(); await key(); },
        enter,
        async water() {
            await enter();
            for (let i = 0; i < 4; i++) {   // the lever starts the wheel when both valves are open, and shuts both when they aren't
                await go(AT.waterLever, 'the water lever', 1); await pull(LOC.waterLever);
                if (said(/water wheel starting up/i)) return;
                await go(AT.valve1, 'the east valve', 1); await pull(LOC.valve1);
                await go(AT.valve2, 'the west valve', 1); await pull(LOC.valve2);
            }
        },
        async bellows() {
            await enter(); await box(LOC.needleBox, ITEM.needle, AT.needleBox); await box(LOC.leatherBox, ITEM.leather, AT.leatherBox);
            await go(AT.bellows, 'the bellows', 1); await pull(LOC.bellows);
        },
        async lava() {
            await enter();
            if (!held(ITEM.lava)) { await box(LOC.bowlBox, ITEM.bowl, AT.bowlBox); await go(AT.trough, 'the lava trough', 1); await use(LOC.trough, 'the lava trough', () => held(ITEM.lava), [], ITEM.bowl); }
            await go(AT.furnace, 'the furnace', 1); await use(LOC.furnace, 'the furnace', () => !held(ITEM.lava), [], ITEM.lava); await sdk.waitForTicks(6);
        },
        async shield() {
            await enter(); await book();
            if (!held(ITEM.bar)) {
                for (let i = 0; i < 6 && !held(ITEM.ore); i++) {
                    await go(AT.rocks, 'the elemental rocks', 3);
                    const ore = () => sdk.getGroundItems().find(g => g.id === ITEM.ore);
                    if (!ore()) { await pull(LOC.rock); await q.fight(ROCK_ELEMENTAL, 'the rock', () => !!ore()); }
                    await bot.pickupItem(ore()!);
                }
                if (count(ITEM.coal) < 4) throw new Error('no coal left');
                for (let i = 0; i < 4 && !held(ITEM.bar); i++) {
                    await go(AT.furnace, 'the furnace', 1);
                    const f = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.furnace); if (f) await sdk.sendUseItemOnLoc(slot(ITEM.ore)!.slot, f.x, f.z, f.id);
                    await sdk.waitForCondition(() => held(ITEM.bar), 8_000).catch(() => {});
                    if (!held(ITEM.bar)) { await go(AT.airLever, 'the air lever', 1); await pull(LOC.airLever); }   // the bellows have to be blowing
                }
            }
            await go(AT.workbench, 'the workbench', 1); await use(LOC.workbench, 'the workbench', () => !held(ITEM.bar), [], ITEM.bar); await sdk.waitForTicks(6);
        },
    });
}, { timeout: 90 * 60_000 });
if (import.meta.main) await main();
