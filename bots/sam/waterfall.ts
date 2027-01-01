import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Waterfall Quest, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/waterfall.ts      without STEP it only says what comes next
const JOURNAL = 7350;
const ITEM = { book: 292, golrieKey: 293, pebble: 294, amulet: 295, urn: 296, key: 298, shark: 385, fire: 554, water: 555, air: 556, earth: 557, law: 563, rope: 954, coins: 995 };
const NPC = { almera: 304, golrie: 306 };
const LOC = { stairsUp: 1738, stairsDown: 1740, cellarDown: 5250, cellarUp: 1757, raft: 1987, books: 1989, golrieCrate: 1990, golrieGate: 1991, grave: 1992, coffin: 1993, chestShut: 1994, chestOpen: 1995, rock: 1996, crate: 1999, door: 2002, pillar: 2004, queen: 2006, ledge: 2010, chalice: 2014, tree: 2020 };
const AT = {
    aubury: { x: 3253, z: 3401 }, ardougne: { x: 2655, z: 3283 }, aemad: { x: 2613, z: 3293 }, seers: { x: 2725, z: 3491 }, almera: { x: 2522, z: 3497 }, raft: { x: 2510, z: 3494 },
    hadley: { x: 2518, z: 3428 }, books: { x: 2520, z: 3428 }, cellar: { x: 2533, z: 3156 }, golrieCrate: { x: 2548, z: 9566 }, golrieGate: { x: 2515, z: 9575 },
    grave: { x: 2558, z: 3443 }, chest: { x: 2530, z: 9845 }, coffin: { x: 2542, z: 9813 }, tombUp: { x: 2555, z: 9844 }, rock: { x: 2512, z: 3476 },
    crate: { x: 2589, z: 9887 }, door1: { x: 2568, z: 9893 }, door2: { x: 2566, z: 9901 }, queen: { x: 2565, z: 9915 },
};
export const PILLARS: Pt[] = [2562, 2569].flatMap(x => [9910, 9912, 9914].map(z => ({ x, z })));

export type Step = 'start' | 'hudon' | 'book' | 'tomb' | 'falls' | 'ashes';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/Chalice was floating out of/i.test(text)) return 'ashes';
    if (/managed to enter the tomb/i.test(text)) return 'falls';
    if (/pebble is used to enter the tomb/i.test(text)) return 'tomb';
    if (/need to do a little research/i.test(text)) return 'book';
    if (/offered to help find/i.test(text)) return 'hudon';
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, talk, take, pack, tele } = q;
    const count = (id: number) => slot(id)?.count ?? 0, under = () => me().worldZ > 6000, inTomb = () => under() && me().worldX > 2520 && me().worldX < 2570 && me().worldZ < 9860;
    const TRAVEL: [number, number][] = [[ITEM.law, 5], [ITEM.air, 40], [ITEM.coins, 1000], [ITEM.shark, 10]];
    const camelot = async () => { if (me().worldX > 2800 || me().worldX < 2300) await tele('camelot'); };

    async function board() {
        if (!held(ITEM.law)) throw new Error('not packed for the raft');
        await go(AT.raft, 'the raft', 1); await use(LOC.raft, 'the raft', () => me().worldZ < 3490);
        await sdk.waitForTicks(4); await h.chat();
    }
    async function tomb() {   // no armour, weapons or runes in there
        if (!inTomb()) {
            const withGolrie = under() && q.near(AT.golrieGate, 12) && me().worldZ >= 9576;
            if (!held(ITEM.pebble) && !withGolrie) {
                await camelot(); await pack(AT.ardougne, TRAVEL, [ITEM.pebble, ITEM.golrieKey]);
            }
            if (!held(ITEM.pebble)) {
                if (!withGolrie) {
                await go(AT.cellar, "Golrie's ladder", 2); await use(LOC.cellarDown, "Golrie's ladder", under);
                if (!held(ITEM.golrieKey)) { await go(AT.golrieCrate, 'the crate', 2); await use(LOC.golrieCrate, 'the crate', () => held(ITEM.golrieKey)); }
                await go(AT.golrieGate, "Golrie's gate", 0); await use(LOC.golrieGate, "Golrie's gate", () => me().worldZ >= 9576, [], ITEM.golrieKey);
                }
                await talk(NPC.golrie, 'Golrie'); await q.listen(() => held(ITEM.pebble)); await h.chat();   // he rummages before he hands it over
                if (!held(ITEM.pebble)) throw new Error('Golrie kept the pebble');
            }
            if (under()) {   // still in Golrie's cellar
                if (me().worldZ >= 9576) { await go({ x: 2515, z: 9576 }, "Golrie's gate", 0); await use(LOC.golrieGate, "Golrie's gate", () => me().worldZ <= 9575); }
                await go({ x: 2533, z: 9556 }, 'the way up', 2); await use(LOC.cellarUp, 'the way up', () => !under());
            }
            await go(AT.ardougne, 'the bank', 3); await q.strip();
            await take(ITEM.pebble, 1); await take(ITEM.shark, 14); await bot.closeBank();
            await go(AT.grave, "Glarial's grave", 2); await use(LOC.grave, "Glarial's grave", under, [], ITEM.pebble);
        }
        await q.eat(70);
        if (!held(ITEM.amulet)) {
            await go(AT.chest, 'the chest', 2);
            if ((await sdk.scanNearbyLocs(8)).some(l => l.id === LOC.chestShut)) await use(LOC.chestShut, 'the chest', () => sdk.getNearbyLocs().some(l => l.id === LOC.chestOpen));
            await use(LOC.chestOpen, 'the open chest', () => held(ITEM.amulet));
        }
        await q.eat(70);
        if (!held(ITEM.urn)) { await go(AT.coffin, 'the coffin', 2); await use(LOC.coffin, 'the coffin', () => held(ITEM.urn)); }
        await go(AT.tombUp, 'the way up', 2); await use(LOC.cellarUp, 'the way up', () => !under());
    }
    /** From anywhere to the pillar room, or straight to the chalice once the floor is up. */
    async function toRoom() {
        if (me().worldZ >= 9902) return;
        if (!under()) {
            await go(AT.ardougne, 'the bank', 3); await q.dress();
            await pack(AT.ardougne, [...TRAVEL, [ITEM.earth, 6], [ITEM.water, 6], [ITEM.urn, 1]], [ITEM.amulet, ITEM.rope]);   // the amulet goes on the statue at the end
            await q.buy(ITEM.rope, 1, AT.aemad, /^aemad$/i, /^rope$/i);
            await board();
            await go(AT.rock, 'the end of the island', 1); await use(LOC.rock, 'the rock', () => me().worldZ <= 3469, [], ITEM.rope);
            await use(LOC.tree, 'the tree', () => me().worldZ <= 3464, [], ITEM.rope);
            await use(LOC.ledge, 'the ledge door', under);
        }
        if (!held(ITEM.key)) { await go(AT.crate, 'the crate', 2); await use(LOC.crate, 'the crate', () => held(ITEM.key)); }
        if (me().worldZ < 9894) { await go(AT.door1, 'the first door', 0); await use(LOC.door, 'the first door', () => me().worldZ >= 9894, [], ITEM.key); }
        await go(AT.door2, 'the second door', 0); await use(LOC.door, 'the second door', () => me().worldZ >= 9902 || me().worldX > 2590, [], ITEM.key);
        await q.eat(70);
    }
    async function pour() {
        await h.scan('the chalice room', 8);
        while (h.freeSlots() < 5 && held(ITEM.shark)) { await sdk.sendDropItem(slot(ITEM.shark)!.slot); await sdk.waitForTicks(2); }
        await use(LOC.chalice, 'the chalice', () => !held(ITEM.urn), [], ITEM.urn);
        await sdk.waitForTicks(6);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (!held(ITEM.fire) || count(ITEM.law) < 2) { await camelot(); await pack(AT.seers, [...TRAVEL, [ITEM.fire, 1], [ITEM.earth, 3]]); }
            if (count(ITEM.earth) < 6) { await tele('varrock'); await q.buy(ITEM.earth, 10, AT.aubury, /^aubury$/i, /^earth rune$/i); await tele('camelot'); }
            await go(AT.almera, 'Almera', 3); await talk(NPC.almera, 'Almera', [/how can i help/i]);
        },
        hudon: async () => { await camelot(); await board(); },
        book: async () => {
            if (!q.near(AT.hadley, 5) && me().worldZ > 3470 && me().worldZ < 3490 && Math.abs(me().worldX - 2512) < 4) {   // off the island: the river throws him out by the tourist office
                await go(AT.rock, 'the end of the island', 1); await use(LOC.rock, 'the river', () => me().worldZ < 3430);
                await sdk.waitForTicks(3);
            }
            if (me().level === 0) { await go(AT.hadley, "Hadley's house", 1); await use(LOC.stairsUp, 'the stairs', () => me().level === 1); }
            if (!held(ITEM.book)) { await go(AT.books, 'the bookcase', 1); await use(LOC.books, 'the bookcase', () => held(ITEM.book)); }
            await sdk.sendUseItem(slot(ITEM.book)!.slot); await sdk.waitForTicks(3); await bot.closeInterface();
            await use(LOC.stairsDown, 'the stairs', () => me().level === 0);
        },
        tomb,
        falls: async () => {
            const banked = async () => { await go(AT.ardougne, 'the bank', 3); await bot.openBank(); const has = [ITEM.amulet, ITEM.urn].every(id => held(id) || sdk.getBankItems().some(i => i.id === id)); await bot.closeBank(); return has; };
            if (inTomb() || !under() && !(held(ITEM.amulet) && held(ITEM.urn)) && !await banked()) await tomb();
            await toRoom();
            for (const p of PILLARS) for (const rune of [ITEM.air, ITEM.earth, ITEM.water]) {
                await go(p, 'a pillar', 1);
                const before = count(rune);
                for (let i = 0; i < 4 && count(rune) === before && !/remember putting/i.test(q.last()); i++) {
                    if (!before) throw new Error(`out of rune ${rune}`);
                    await sdk.sendUseItemOnLoc(slot(rune)!.slot, p.x, p.z, LOC.pillar);
                    await sdk.waitForCondition(() => count(rune) < before || /remember putting/i.test(q.last()), 5_000).catch(() => {});
                }
                await sdk.waitForTicks(1);
            }
            await go(AT.queen, 'the statue', 1); await use(LOC.queen, "Glarial's statue", () => me().worldX > 2590, [], ITEM.amulet);
            await pour();
        },
        ashes: async () => { if (me().worldX < 2595 || !under()) await toRoom(); await pour(); },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
