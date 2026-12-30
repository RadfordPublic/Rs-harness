import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Merlin's Crystal, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/merlins_crystal.ts      without STEP it only says what comes next
const JOURNAL = 7368;
const ITEM = { repellent: 28, wax: 30, lit: 32, excalibur: 35, candle: 38, shark: 385, bones: 530, fire: 554, water: 555, air: 556, law: 563, tinder: 590, coins: 995, bucket: 1925, bread: 2309 };
const NPC = { bat: 78, lancelot: 239, gawain: 240, mordred: 247, lady: 250, arthur: 251, candles: 562 };
const LOC = { jeweller: 59, altar: 61, crystal: 62, crate: 63, hive: 68, keepDoor: 72, upKeep: 1722, upStairs: 1725, downStairs: 1726, ladder: 1747, ladderDown: 1746 };
const AT = {
    ardougne: { x: 2655, z: 3283 }, arthur: { x: 2763, z: 3513 }, gawain: { x: 2762, z: 3506 }, stairs: { x: 2752, z: 3512 }, lancelot: { x: 2759, z: 3514 },
    crate: { x: 2801, z: 3441 }, keepUp: { x: 2771, z: 3403 }, keepUp2: { x: 2771, z: 3400 }, mordred: { x: 2769, z: 3402 }, keepDoor: { x: 2764, z: 3401 }, bat: { x: 2758, z: 3401 },
    candles: { x: 2799, z: 3439 }, repellent: { x: 2807, z: 3450 }, hive: { x: 2760, z: 3442 }, altar: { x: 3239, z: 3606 }, lady: { x: 2923, z: 3405 }, baker: { x: 2656, z: 3311 }, jeweller: { x: 3017, z: 3246 },
    symbol: { x: 2780, z: 3515 }, ladder: { x: 2768, z: 3493 },
};

export type Step = 'start' | 'gawain' | 'lancelot' | 'keep' | 'bind' | 'smash' | 'reward';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/Now that Merlin is freed/i.test(text)) return 'reward';
    if (/I should free Merlin/i.test(text)) return 'smash';
    if (/To bind Thrantax/i.test(text)) return 'bind';
    if (/delivery by sea/i.test(text)) return 'keep';
    if (/impenetrable fortress/i.test(text)) return 'lancelot';
    if (/ask the other Knights/i.test(text)) return 'gawain';
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, talk, listen, tele, pickUp } = q;
    let page = '';
    const level = (n: number) => () => me().level === n;
    const enough = () => ([[ITEM.law, 4], [ITEM.air, 14], [ITEM.fire, 1], [ITEM.water, 1]] as const).every(([id, n]) => (slot(id)?.count ?? 0) >= n);
    async function ready() {   // at home once, before he sets off
        if (enough()) return;
        await q.pack(AT.ardougne, [[ITEM.law, 8], [ITEM.air, 40], [ITEM.fire, 3], [ITEM.water, 3], [ITEM.coins, 1000], [ITEM.tinder, 1], [ITEM.bucket, 1], [ITEM.shark, 12]],
            [ITEM.bread, ITEM.repellent, ITEM.bones, ITEM.candle, ITEM.excalibur]);
        if (!held(ITEM.excalibur)) await q.buy(ITEM.bread, 1, AT.baker, /^baker$/i, /^bread$/i);   // for the beggar
        await tele('camelot');
    }
    async function toArthur() { if (!q.near(AT.arthur, 80)) await tele('camelot'); await go(AT.arthur, 'King Arthur', 3); }

    await q.follow<Step>(async () => readJournal(page = await q.journal(JOURNAL)), {
        start: async () => { await ready(); await toArthur(); await talk(NPC.arthur, 'King Arthur', [/become a knight/i]); },
        gawain: async () => { await go(AT.gawain, 'Sir Gawain', 4); await talk(NPC.gawain, 'Sir Gawain', [/how Merlin got trapped/i, /thank you for the information/i]); },
        lancelot: async () => {
            if (me().level === 0) { await go(AT.stairs, 'the stairs', 2); await use(LOC.upStairs, 'the stairs', level(1)); }
            await go(AT.lancelot, 'Sir Lancelot', 4); await talk(NPC.lancelot, 'Sir Lancelot', [/how to get into Morgan/i]);
            await go(AT.stairs, 'the stairs', 2); await use(LOC.downStairs, 'the stairs', level(0));
        },
        keep: async () => {
            const inside = () => me().worldX >= 2764 && me().worldX <= 2782 && me().worldZ >= 3392 && me().worldZ <= 3410;
            if (!inside()) {
                await go(AT.crate, "Arhein's crate", 2);
                const crate = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.crate);
                if (!crate) throw new Error('no crate to hide in');
                await sdk.sendInteractLoc(crate.x, crate.z, crate.id, 2);
                await listen(inside, [/^yes/i]);
                await h.chat([/^yes/i]);
                if (!inside()) throw new Error(`the crate went nowhere: ${h.pos()}`);
            }
            if (me().level === 0) { await go(AT.keepUp, 'the keep stairs', 2); await use(LOC.upKeep, 'the keep stairs', level(1)); }
            if (me().level === 1) { await go(AT.keepUp2, 'the upper stairs', 2); await use(LOC.upKeep, 'the upper stairs', level(2)); }
            await go(AT.mordred, 'Sir Mordred', 4);
            for (let i = 0; i < 4; i++) {   // attacking may only make him talk; Morgan stops the fight when he falls
                await q.fight(NPC.mordred, 'Sir Mordred', () => !!sdk.getState()?.dialog.isOpen);
                if (/untrap|magic symbol/i.test(await h.chat([/untrap Merlin/i, /OK I will go do all that/i]))) break;
            }
        },
        bind: async () => {
            await ready();
            await leaveKeep();
            const words = /magic words from the Chaos Altar memorised/i.test(page);
            if (!held(ITEM.bones)) {
                if (!q.near(AT.bat, 20)) { if (!q.near(AT.arthur, 120)) await tele('camelot'); await go(AT.bat, 'the bats', 4); }
                const bones = () => sdk.getGroundItems().find(g => g.id === ITEM.bones && g.distance <= 8);
                await q.fight(NPC.bat, 'a bat', () => !!bones());
                for (let i = 0; i < 5 && !held(ITEM.bones); i++) { const b = bones(); if (b) await bot.pickupItem(b); }
                if (!held(ITEM.bones)) throw new Error('the bat bones got away');
            }
            if (!held(ITEM.candle) && !held(ITEM.lit)) {
                if (!q.near(AT.candles, 120)) await tele('camelot');
                if (!held(ITEM.wax)) {
                    await go(AT.candles, 'the candle maker', 3); await talk(NPC.candles, 'the candle maker', [/black candles/i]);
                    if (!held(ITEM.repellent)) await pickUp(ITEM.repellent, AT.repellent, 'insect repellent');
                    await go(AT.hive, 'the beehives', 3);
                    for (let i = 0; i < 5 && !held(ITEM.wax); i++) for (const id of [ITEM.repellent, ITEM.bucket]) {
                        const hive = (await sdk.scanNearbyLocs(10)).filter(l => l.id === LOC.hive).sort((a, b) => a.distance - b.distance)[0];
                        if (!hive || !held(id)) continue;
                        await sdk.sendUseItemOnLoc(slot(id)!.slot, hive.x, hive.z, hive.id);
                        await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {}); await h.chat();
                    }
                    if (!held(ITEM.wax)) throw new Error(`no wax: ${q.last()}`);
                }
                await go(AT.candles, 'the candle maker', 3);
                for (let i = 0; i < 3 && !held(ITEM.candle); i++) await talk(NPC.candles, 'the candle maker', [/black candles/i]);
                if (!held(ITEM.candle)) throw new Error('no black candle');
            }
            if (!words) {
                await tele('varrock'); await go(AT.altar, 'the chaos altar', 2);
                for (let i = 0, said = ''; !/Snarthon/i.test(said); i++) {
                    if (i > 4) throw new Error('no words on the altar');
                    await sdk.sendInteractLoc(3239, 3608, LOC.altar, 2);
                    await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {}); said = await h.chat();
                }
            }
            if (!held(ITEM.excalibur)) {
                await tele('falador'); await go(AT.lady, 'the Lady of the Lake', 3); await talk(NPC.lady, 'the Lady of the Lake', [/seek the sword/i]);
                await go(AT.jeweller, "the jeweller's door", 1); await use(LOC.jeweller, 'the beggar', () => held(ITEM.excalibur), [/^yes/i]);
            }
            if (!held(ITEM.lit)) await q.mix(ITEM.tinder, ITEM.candle, ITEM.lit);
            await tele('camelot'); await go(AT.symbol, 'the magic symbol', 0);
            await sdk.sendDropItem(slot(ITEM.bones)!.slot);
            await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {});
            await h.chat([/^Snarthon Candtrick Termanto/i]);
        },
        smash: async () => {
            if (me().level === 0) { if (!q.near(AT.arthur, 80)) await tele('camelot'); await go(AT.ladder, "Merlin's tower", 1); await use(LOC.ladder, 'the tower ladder', level(1)); }
            if (me().level === 1) await use(LOC.ladder, 'the upper ladder', level(2));
            await use(LOC.crystal, 'the crystal', () => h.messages().slice(-8).some(m => /it shatters/i.test(m)), [], ITEM.excalibur);
        },
        reward: async () => {
            for (; me().level > 0;) { const l = me().level; await use(LOC.ladderDown, 'the tower ladder', level(l - 1)); }
            await toArthur(); await talk(NPC.arthur, 'King Arthur');
        },
    });

    /** Out by the front doors, which only open from inside. */
    async function leaveKeep() {
        if (!(me().worldX >= 2764 && me().worldX <= 2782 && me().worldZ >= 3392 && me().worldZ <= 3410)) return;
        for (; me().level > 0;) { const l = me().level; await use(1723, 'the keep stairs', level(l - 1)); }
        await go(AT.keepDoor, 'the front doors', 1); await use(LOC.keepDoor, 'the front doors', () => me().worldX <= 2763);
    }
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
