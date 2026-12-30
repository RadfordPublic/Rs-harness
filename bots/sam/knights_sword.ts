import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// The Knight's Sword, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/knights_sword.ts
// Needs mining 10 and cooking 10, and in the bank: iron ore and a rune pickaxe.
const JOURNAL = 7346;
const ITEM = { shark: 385, ore: 440, fire: 554, water: 555, air: 556, law: 563, portrait: 666, sword: 667, blurite: 668, coins: 995, pick: 1275, flour: 1933, jug: 1935, jugWater: 1937, berries: 1951, dough: 1953, dish: 2313, shell: 2315, rawPie: 2321, pie: 2325, bar: 2351 };
const NPC = { thurgo: 604, vyvin: 605, squire: 606, reldo: 647 };
const LOC = { sink: 874, stairs: 1722, ladder: 1747, cellarUp: 1755, cellarDown: 1759, blurite: 2110, cupboard: 2271, openCupboard: 2272, range: 2728, furnace: 2781 };
const AT = {
    falador: { x: 2946, z: 3369 }, store: { x: 2957, z: 3387 }, furnace: { x: 2974, z: 3369 }, squire: { x: 2977, z: 3343 }, reldo: { x: 3209, z: 3494 }, dish: { x: 3222, z: 3493 }, wydin: { x: 3014, z: 3205 }, range: { x: 3018, z: 3236 },
    thurgo: { x: 3001, z: 3144 }, cave: { x: 3008, z: 3151 }, rock: { x: 3049, z: 9567 }, caveLadder: { x: 3008, z: 9550 }, ladder: { x: 2993, z: 3341 }, stairs: { x: 2983, z: 3339 }, cupboard: { x: 2984, z: 3335 },
};

export type Step = 'start' | 'reldo' | 'pie' | 'ask' | 'picture' | 'portrait' | 'materials' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/I should return it to the Squire/i, 'finish'], [/he will need two Iron Bars/i, 'materials'], [/told me about a portrait/i, 'portrait'], [/needs a picture of the sword/i, 'picture'],
        [/gained his trust/i, 'ask'], [/LOVE redberry pies/i, 'pie'], [/suggests I speak to Reldo/i, 'reldo'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, slot, held, go, use, talk, tele } = q;
    const bars = () => sdk.getInventory().filter(i => i.id === ITEM.bar).length, below = () => me().worldZ > 6400;
    const thurgo = async (answers: RegExp[]) => { await go(AT.thurgo, 'Thurgo', 1); await talk(NPC.thurgo, 'Thurgo', answers); };
    const squire = async (answers: RegExp[] = []) => { if (!near(AT.squire, 60)) await tele('falador'); await go(AT.squire, 'the squire'); await talk(NPC.squire, 'the squire', answers); };
    /** Everything for the trip, with two iron bars smelted on the way. Half the ore is lost in smelting. */
    async function kit() {
        if (held(ITEM.pick) && bars() >= 2) return;
        if (!near(AT.falador, 60) && held(ITEM.law)) await tele('falador');
        await q.pack(AT.falador, [[ITEM.coins, 500], [ITEM.law, 6], [ITEM.air, 24], [ITEM.water, 4], [ITEM.fire, 2], [ITEM.pick, 1], [ITEM.ore, 12], [ITEM.shark, 5]], [ITEM.portrait, ITEM.blurite, ITEM.pie]);
        await go(AT.furnace, 'the furnace', 1);
        while (bars() < 2 && held(ITEM.ore)) {
            const ore = () => sdk.getInventory().filter(i => i.id === ITEM.ore).length, had = ore();
            await sdk.sendUseItemOnLoc(slot(ITEM.ore)!.slot, 2975, 3368, LOC.furnace);
            await sdk.waitForCondition(() => ore() < had, 8_000).catch(() => {}); await sdk.waitForTicks(3); await h.chat();
        }
        if (bars() < 2) throw new Error(`only ${bars()} iron bars: ${q.last()}`);
    }
    async function mix(a: number, b: number, made: number) {
        for (let i = 0; i < 4 && !held(made); i++) { await sdk.sendUseItemOnItem(slot(a)!.slot, slot(b)!.slot); await q.listen(() => held(made), [/pastry/i]); }
        if (!held(made)) throw new Error(`could not make item ${made}: ${q.last()}`);
        await h.chat(); await sdk.waitForTicks(1);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            await kit(); await q.buy(ITEM.jug, 1, AT.store, /shop ?keeper|shop assistant/i, /^jug$/i);
            await squire([/And how is life as a squire/i, /I can make a new sword/i, /So would these dwarves/i, /I'll give it a go/i]);
        },
        reldo: async () => { await tele('varrock'); await go(AT.reldo, 'Reldo'); await talk(NPC.reldo, 'Reldo', [/about the Imcando dwarves/i]); },
        pie: async () => {
            for (let burnt = 0; !held(ITEM.pie); burnt++) {
                if (burnt > 2) throw new Error('burnt three pies');
                if (!held(ITEM.rawPie)) {
                    if (!held(ITEM.dish) || !held(ITEM.jugWater)) {
                        if (!near(AT.dish, 60)) await tele('varrock');
                        await q.pickUp(ITEM.dish, AT.dish, 'a pie dish', 1); await use(LOC.sink, 'the sink', () => held(ITEM.jugWater), [], ITEM.jug);
                    }
                    if (!near(AT.wydin, 100)) await tele('falador');
                    await q.buy(ITEM.flour, 1, AT.wydin, /wydin/i, /^pot of flour$/i); await q.buy(ITEM.berries, 1, AT.wydin, /wydin/i, /^redberries$/i);
                    await mix(ITEM.flour, ITEM.jugWater, ITEM.dough); await mix(ITEM.dough, ITEM.dish, ITEM.shell); await mix(ITEM.berries, ITEM.shell, ITEM.rawPie);
                }
                await go(AT.range, 'the range', 1); await use(LOC.range, 'the range', () => !held(ITEM.rawPie), [], ITEM.rawPie);
            }
            await thurgo([/redberry pie/i]);
        },
        ask: () => thurgo([/special sword/i]),
        picture: () => squire(),
        portrait: async () => {
            if (!held(ITEM.portrait)) {
                if (!near(AT.squire, 60)) await tele('falador');
                if (me().level === 0) { await go(AT.ladder, 'the castle ladder', 1); await use(LOC.ladder, 'the castle ladder', () => me().level === 1); }
                if (me().level === 1) { await go(AT.stairs, 'the stairs', 1); await use(LOC.stairs, 'the stairs', () => me().level === 2); }
                await go(AT.cupboard, "Sir Vyvin's cupboard", 1);
                for (let i = 0; i < 40 && !held(ITEM.portrait); i++) {   // he stops anyone he is standing next to
                    const vyvin = () => sdk.getNearbyNpcs().find(n => n.id === NPC.vyvin);
                    await sdk.waitForCondition(() => { const v = vyvin(); return !v || Math.max(Math.abs(v.x - me().worldX), Math.abs(v.z - me().worldZ)) > 1; }, 20_000).catch(() => {});
                    const c = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.cupboard || l.id === LOC.openCupboard);
                    if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1);
                    await sdk.waitForCondition(s => s.dialog.isOpen || held(ITEM.portrait), 2_500).catch(() => {}); await h.chat();
                }
                if (!held(ITEM.portrait)) throw new Error(`no portrait: ${q.last()}`);
                await tele('falador');
            }
            await thurgo([/About that sword/i]);
        },
        materials: async () => {
            await kit();
            if (!held(ITEM.blurite)) {
                if (!below()) { await go(AT.cave, 'the ice cave', 1); await use(LOC.cellarDown, 'the ice cave ladder', below); }
                await go(AT.rock, 'the blurite rock', 1); await use(LOC.blurite, 'the blurite rock', () => held(ITEM.blurite)); await q.eat();
            }
            if (below()) { await go(AT.caveLadder, 'the ladder out', 2); await use(LOC.cellarUp, 'the ladder out', () => !below()); }
            await thurgo([/About that sword/i]);
        },
        finish: () => squire(),
    });
}, { timeout: 45 * 60_000 });

if (import.meta.main) await main();
