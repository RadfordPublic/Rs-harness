import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Prince Ali Rescue, start to finish. The journal and what he carries say what comes next, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/prince_ali.ts
const JOURNAL = 7342;
const ITEM = {
    shark: 385, clay: 434, ashes: 592, tinder: 590, rope: 954, coins: 995, skirt: 1013, logs: 1511, shears: 1735, wool: 1737, ball: 1759, softclay: 1761, yellowdye: 1765, beer: 1917,
    bucket: 1925, water: 1929, flour: 1933, berries: 1951, onion: 1957, bar: 2349, key: 2418, blondwig: 2419, wig: 2421, print: 2423, paste: 2424,
};
const NPC = { sheep: 43, leela: 915, joe: 916, jailer: 917, ned: 918, keli: 919, ali: 920, aggie: 922, hassan: 923, osman: 924 };
const LOC = { fountain: 879, clay: 2109, wheel: 2644, cell: 2881, onion: 3366 };
const AT = {
    bank: { x: 3185, z: 3436 }, thessalia: { x: 3206, z: 3417 }, inn: { x: 3225, z: 3400 }, clay: { x: 3181, z: 3373 }, fountain: { x: 3238, z: 3432 }, store: { x: 3212, z: 3247 }, sheep: { x: 3201, z: 3266 }, fire: { x: 3087, z: 3250 }, draynor: { x: 3093, z: 3243 }, stairs: { x: 3206, z: 3209 },
    onions: { x: 3187, z: 3267 }, wydin: { x: 3014, z: 3206 }, ned: { x: 3100, z: 3258 }, aggie: { x: 3086, z: 3258 }, leela: { x: 3113, z: 3262 }, keli: { x: 3127, z: 3245 }, cell: { x: 3123, z: 3244 },
    hassan: { x: 3301, z: 3163 }, osman: { x: 3287, z: 3180 }, shantay: { x: 3304, z: 3123 },
};
export type Step = 'start' | 'osman' | 'disguise' | 'guard' | 'keli' | 'prince' | 'finish';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [   // latest first: the older lines stay on the page
        [/QUEST COMPLETE/, 'done'], [/I should return to Hassan/i, 'finish'], [/I can now free Prince Ali/i, 'prince'], [/deal with Lady Keli/i, 'keli'],
        [/deal with the Guard/i, 'guard'], [/To do this I should/i, 'disguise'], [/I should go and speak to Osman/i, 'osman'], [/I can start this quest/i, 'start'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return step;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, talk } = q;
    const many = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const water = () => held(ITEM.water) ? undefined : use(LOC.fountain, 'the fountain', () => held(ITEM.water), [], ITEM.bucket);
    const keliThere = () => sdk.getNearbyNpcs().some(n => n.id === NPC.keli && n.distance < 12);
    /** The jail guards attack on sight and cut every conversation short, so they go first. */
    async function clear() {
        const near = () => sdk.getNearbyNpcs().some(n => n.id === NPC.jailer && n.distance < 9 && n.hp !== 0 && n.reachable !== false);
        if (near()) await q.fight(NPC.jailer, 'the jail guards', () => !near());
    }
    async function tie() {
        await go(AT.keli, 'Lady Keli', 2); await clear();
        for (let i = 0; i < 6 && keliThere(); i++) {
            await sdk.sendUseItemOnNpc(slot(ITEM.rope)!.slot, sdk.getNearbyNpcs().find(n => n.id === NPC.keli)!.index);
            await q.listen(() => !keliThere());
        }
        await h.chat();
    }

    /** Everything from around Varrock and Lumbridge, on the way to Al Kharid. */
    const pickaxe = sdk.getSkill('Mining')!.baseLevel >= 41 ? 1275 : 1265;   // rune, or bronze for a beginner
    async function shop() {
        if (held(ITEM.paste) || held(ITEM.ball) || held(ITEM.wig) || held(ITEM.blondwig)) return;
        if (!held(pickaxe)) await q.pack(AT.bank, [[ITEM.coins, 3000], [ITEM.shark, 4], [ITEM.tinder, 1], [pickaxe, 1], [ITEM.bucket, 1]]);
        await q.buy(ITEM.skirt, 1, AT.thessalia, /thessalia/i, /^pink skirt$/i);
        if (!held(ITEM.softclay)) {
            if (!held(ITEM.clay)) { await go(AT.clay, 'the clay', 1); await use(LOC.clay, 'the clay', () => held(ITEM.clay)); }
            await go(AT.fountain, 'the fountain'); await water(); await q.mix(ITEM.water, ITEM.clay, ITEM.softclay);
        }
        if (!held(ITEM.water)) { await go(AT.fountain, 'the fountain'); await water(); }
        if (many(ITEM.beer) < 3) await go(AT.inn, 'the Blue Moon Inn');
        while (many(ITEM.beer) < 3) { const had = many(ITEM.beer); await h.talk(/^bartender$/i, [/finest ale/i]); if (many(ITEM.beer) === had) throw new Error('no beer'); }
        await q.buy(ITEM.shears, 1, AT.store, /shop (keeper|assistant)/i, /^shears$/i);
        for (let i = 0; i < 15 && many(ITEM.wool) < 3; i++) {
            await go(AT.sheep, 'the sheep', 6);
            const had = many(ITEM.wool), sheep = sdk.getNearbyNpcs().filter(n => n.id === NPC.sheep).sort((a, b) => a.distance - b.distance)[0];
            if (sheep) await bot.useItemOnNpc(slot(ITEM.shears)!, sheep);
            await sdk.waitForCondition(() => many(ITEM.wool) > had, 5_000).catch(() => {});
        }
        if (many(ITEM.onion) < 2) {
            await go(AT.onions, 'the onions');
            for (const n of [1, 2]) await use(LOC.onion, 'an onion', () => many(ITEM.onion) >= n, [], undefined, 2);
        }
        await go(AT.stairs, 'the castle stairs'); await h.climb('up', /^staircase$/i);
        await bot.walkTo(3209, 3213, 0);   // the wheel only works from its north side
        for (const n of [1, 2, 3]) await use(LOC.wheel, 'the spinning wheel', () => many(ITEM.ball) >= n, [], ITEM.wool);
        await h.climb('down', /^staircase$/i);
    }
    async function disguise() {
        if (!held(ITEM.bar) && !held(ITEM.key) && !held(ITEM.print) && held(ITEM.softclay)) await q.buy(ITEM.bar, 1, AT.shantay, /^shantay$/i, /^bronze bar$/i);
        if (!held(ITEM.paste)) {
            await q.buy(ITEM.flour, 1, AT.wydin, /wydin/i, /^pot of flour$/i); await q.buy(ITEM.berries, 1, AT.wydin, /wydin/i, /^redberries$/i);
            if (!held(ITEM.ashes)) {
                if (!held(ITEM.logs)) {
                    await go(AT.draynor, 'the bank'); if (!(await bot.openBank()).success) throw new Error("the bank won't open");
                    await q.take(ITEM.logs, 1); await bot.closeBank();
                }
                await go(AT.fire, 'open ground', 1); await bot.burnLogs(slot(ITEM.logs)!);
                await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === ITEM.ashes), 200_000);
                await q.pickUp(ITEM.ashes, AT.fire, 'the ashes', 4);
            }
            await go(AT.aggie, 'Aggie'); await talk(NPC.aggie, 'Aggie', [/way to make skin paste/i, /mix me some skin paste/i]);
        }
        if (!held(ITEM.blondwig)) {
            if (!held(ITEM.yellowdye)) { await go(AT.aggie, 'Aggie'); await h.talk(/^aggie$/i, [/can you make dyes/i, /need to make yellow dye/i, /make me some yellow dye/i]); }
            if (!held(ITEM.wig)) { await go(AT.ned, 'Ned'); await talk(NPC.ned, 'Ned', [/other things from wool/i, /some sort of wig/i, /make me a wig/i]); }
            await q.mix(ITEM.yellowdye, ITEM.wig, ITEM.blondwig);
        }
        for (let i = 0; i < 3 && many(ITEM.rope) < 2; i++) { await go(AT.ned, 'Ned'); await talk(NPC.ned, 'Ned', [/like some rope/i, /sell me some rope/i]); }   // the second is for when Keli is back too soon
        if (!held(ITEM.key)) {
            if (held(ITEM.softclay)) {
                await go(AT.keli, 'Lady Keli');
                for (let i = 0; i < 6 && !held(ITEM.print); i++) { await clear(); await talk(NPC.keli, 'Lady Keli', [/^heard of you\?/i, /latest plan/i, /try to get him out/i, /see the key/i, /touch the key/i]); }
                if (!held(ITEM.print)) throw new Error('no print of the key');
            }
            if (held(ITEM.print)) { await go(AT.osman, 'Osman'); await talk(NPC.osman, 'Osman', [/find the other items/i]); }
        }
        await go(AT.leela, 'Leela'); await talk(NPC.leela, 'Leela', [/rest of the escape/i]);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await shop(); await go(AT.hassan, 'Hassan'); await talk(NPC.hassan, 'Hassan', [/can I help you/i]); },
        osman: async () => { await go(AT.osman, 'Osman'); await talk(NPC.osman, 'Osman', [/first thing I must do/i, /better go find/i]); },
        disguise,
        guard: async () => { for (let i = 0; i < 6 && held(ITEM.beer); i++) { await go(AT.cell, 'Joe'); await clear(); await talk(NPC.joe, 'Joe', [/some beer here/i]); } },
        keli: tie,
        prince: async () => {
            if (keliThere()) await tie();
            await go(AT.cell, 'the cell', 1); await use(LOC.cell, 'the cell door', () => me().worldZ <= 3243, [], ITEM.key);
            await talk(NPC.ali, 'Prince Ali');
            await use(LOC.cell, 'the cell door', () => me().worldZ >= 3244);
        },
        finish: async () => {
            if (me().worldX < 3130 && me().worldZ <= 3243 && me().worldZ > 3238 && me().worldX > 3119) await use(LOC.cell, 'the cell door', () => me().worldZ >= 3244);
            await go(AT.hassan, 'Hassan'); await talk(NPC.hassan, 'Hassan');
        },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
