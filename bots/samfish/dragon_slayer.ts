import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { questing } from '../shared/quest';

// Dragon Slayer from the shield to Elvarg in one go (sam/dragon_slayer.ts and sam/melzars_maze.ts did it step by step). The bank must hold a hammer and 12 steel nails: nobody sells nails.
// The journal only counts map pieces in the pack, so every run starts by taking them out of the bank.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/samfish/bot.env bots/samfish/dragon_slayer.ts
const JOURNAL = 7383, TELEGRAB = 1168, GEAR = [1163, 1725, 1305, 1113, 1079];
const ITEM = { pot: 301, shark: 385, clay: 434, fire: 554, water: 555, air: 556, earth: 557, mind: 558, law: 563, silk: 950, plank: 960, coins: 995, pickaxe: 1265, part1: 1535, part2: 1536, part3: 1537, map: 1538, nails: 1539, shield: 1540, mazeKey: 1542, soft: 1761, bowl: 1791, ale: 1907, bucket: 1925, bucketWater: 1929, hammer: 2347 };
const NPC = { duke: 741, elvarg: 742, wormbrain: 745, klarense: 744, oracle: 746, oziach: 747, ned: 918 };
const LOC = { door: 2586, holes: 2589, hatch: 2590, plankOn: 2593, mazeDoor: 2595, rock: 2609, gate: 2608, up: 1747, down: 1746, cellar: 2605, wheel: 2642 };
const AT = {
    draynor: { x: 3092, z: 3245 }, oziach: { x: 3068, z: 3516 }, castle: { x: 3206, z: 3209 }, duke: { x: 3210, z: 3220 }, oracle: { x: 3015, z: 3503 }, jail: { x: 3012, z: 3189 }, thessalia: { x: 3205, z: 3417 }, barmaid: { x: 2957, z: 3371 },
    trapdoor: { x: 3019, z: 3451 }, nurmof: { x: 2999, z: 9844 }, clay: { x: 3053, z: 9817 }, mineTop: { x: 3019, z: 9849 }, sink: { x: 2966, z: 3208 }, gerrant: { x: 3013, z: 3224 }, wheel: { x: 3086, z: 3409 }, magicDoor: { x: 3050, z: 9840 }, chest: { x: 3056, z: 9841 },
    maze: { x: 2941, z: 3248 }, seers: { x: 2724, z: 3493 }, planks: { x: 2554, z: 3574 }, klarense: { x: 3046, z: 3203 }, gangplank: { x: 3047, z: 3204 }, ned: { x: 3100, z: 3257 }, rock: { x: 2834, z: 3256 }, gate: { x: 2846, z: 9637 },
};
/** Melzar's Maze: each keeper drops the key to a door of its colour. Only this door of each colour leads on. */
const KEEPERS = {
    rat: { npc: 748, key: 1543, door: 2596, home: { x: 2930, z: 3252 }, by: { x: 2926, z: 3253 }, past: { x: 2925, z: 3253 } }, ghost: { npc: 749, key: 1544, door: 2597, home: { x: 2929, z: 3249 }, by: { x: 2930, z: 3253 }, past: { x: 2931, z: 3253 } },
    skeleton: { npc: 750, key: 1545, door: 2598, home: { x: 2923, z: 3251 }, by: { x: 2924, z: 3250 }, past: { x: 2924, z: 3249 } }, zombie: { npc: 751, key: 1546, door: 2599, home: { x: 2932, z: 9642 }, by: { x: 2931, z: 9643 }, past: { x: 2930, z: 9643 } },
    Melzar: { npc: 753, key: 1547, door: 2600, home: { x: 2929, z: 9649 }, by: { x: 2929, z: 9651 }, past: { x: 2929, z: 9652 } }, demon: { npc: 752, key: 1548, door: 2601, home: { x: 2936, z: 9650 }, by: { x: 2936, z: 9655 }, past: { x: 2936, z: 9656 } },
};

export type Step = 'oziach' | 'shield' | 'wormbrain' | 'oracle' | 'door' | 'maze' | 'ship' | 'repair' | 'ned' | 'sail' | 'elvarg';
/** Finished lines are struck out but still there, so only the open ones are looked for. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/need to do is kill the dragon/i, 'elvarg'], [/go to my ship in/i, 'sail'], [/speak to Oziach|return to Oziach/i, 'oziach'], [/should ask the Duke/i, 'shield'], [/map was stolen by a/i, 'wormbrain'], [/only the Oracle/i, 'oracle'],
        [/following rhyme/i, 'door'], [/map is in Melzar/i, 'maze'], [/ship for sale/i, 'ship'], [/need some repairs/i, 'repair'], [/need to find a captain/i, 'ned'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, slot, go, use, talk, tele } = q;
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const under = () => me().worldZ > 9000, onCrandor = () => me().worldX > 2810 && me().worldX < 2870 && (me().worldZ < 3320 && me().worldZ > 3220 || me().worldZ > 9600 && me().worldZ < 9700);

    async function kit() {
        if (!near(AT.draynor, 60)) await tele('lumbridge').catch(() => {});   // no runes in the pack: walk
        await go(AT.draynor, 'the bank', 3); await q.dress(GEAR);
        await q.pack(AT.draynor, [[ITEM.coins, 15_000], [ITEM.law, 12], [ITEM.air, 100], [ITEM.water, 5], [ITEM.fire, 3], [ITEM.earth, 3], [ITEM.mind, 30], [ITEM.shark, 6]],
            [ITEM.part1, ITEM.part2, ITEM.part3, ITEM.map, ITEM.shield, ITEM.mazeKey, ITEM.pickaxe, ITEM.bucket, ITEM.silk, ITEM.pot, ITEM.ale, ITEM.soft, ITEM.bowl]);
    }
    const chest = async (shut: number, item: number) => {
        await use(shut, 'the chest', () => sdk.getNearbyLocs().some(l => l.id === shut + 1)); await use(shut + 1, 'the open chest', () => held(item));
    };
    async function mine(down: boolean) {
        if (under() === down) return;
        await go(down ? AT.trapdoor : AT.mineTop, 'the mine ladder', 1); await h.climb(down ? 'down' : 'up', /trapdoor|ladder/i);
        if (under() !== down) throw new Error(`the mine ladder did nothing at ${h.pos()}`);
    }
    async function ladder(id: number, by: { x: number; z: number }, what: string) {
        const from = me().level, z = me().worldZ;
        await go(by, what, 1); await use(id, what, () => me().level !== from || Math.abs(me().worldZ - z) > 3000);
    }
    async function keeper(who: keyof typeof KEEPERS) {
        const k = KEEPERS[who], past = () => near(k.past, 0);
        if (!held(k.key)) {
            await go(k.home, `the ${who}`, 3);
            await q.fight(k.npc, `the ${who}`, () => held(k.key) || sdk.getGroundItems().some(g => g.id === k.key));
            await q.pickUp(k.key, { x: me().worldX, z: me().worldZ }, `the ${who}'s key`, 12);
        }
        await go(k.by, `the ${who}'s door`, 0); await use(k.door, `the ${who}'s door`, () => past() || !held(k.key), [], k.key);
    }
    async function supplies() {
        if (!held(ITEM.silk)) { if (!near(AT.thessalia, 100)) await tele('varrock'); await q.buy(ITEM.silk, 1, AT.thessalia, /thessalia/i, /^silk$/i); }
        if (!held(ITEM.bowl) && !held(ITEM.soft) && !held(ITEM.clay)) {
            await mine(true); await q.buy(ITEM.pickaxe, 1, AT.nurmof, /nurmof/i, /^bronze pickaxe$/i); await go(AT.clay, 'the clay', 1);
            for (let i = 0; i < 20 && !held(ITEM.clay); i++) {
                const rock = (await sdk.scanNearbyLocs(4)).filter(l => l.id === 2108 || l.id === 2109).sort((a, b) => a.distance - b.distance)[0];
                if (rock) await sdk.sendInteractLoc(rock.x, rock.z, rock.id, 1);
                await sdk.waitForCondition(() => held(ITEM.clay), 8_000).catch(() => {});
            }
            if (!held(ITEM.clay)) throw new Error(`no clay: ${q.last()}`);
        }
        if (!held(ITEM.ale)) { if (under()) await tele('falador'); await go(AT.barmaid, 'the barmaid'); await h.talk(/barmaid|emily|kaylee|tina/i, [/what ales are you serving/i, /try the mind bomb/i]); if (!held(ITEM.ale)) throw new Error('no mind bomb'); }
        if (!held(ITEM.bowl) && !held(ITEM.soft)) {
            await go(AT.sink, 'the sink', 1); const sink = (await sdk.scanNearbyLocs(5)).find(l => /sink/i.test(l.name));
            if (!sink) throw new Error(`no sink at ${h.pos()}`);
            if (!held(ITEM.bucketWater)) await use(sink.id, 'the sink', () => held(ITEM.bucketWater), [], ITEM.bucket);
            await q.mix(ITEM.bucketWater, ITEM.clay, ITEM.soft);
        }
        await q.buy(ITEM.pot, 1, AT.gerrant, /gerrant/i, /^lobster pot$/i);
        if (!held(ITEM.bowl)) { await tele('varrock'); await go(AT.wheel, "the potter's wheel", 1); await use(LOC.wheel, "the potter's wheel", () => held(ITEM.bowl), [/bowl/i], ITEM.soft); }
    }
    async function board() {
        if (me().level === 0 && !under()) { await go(AT.gangplank, 'the gangplank', 1); const on = (await sdk.scanNearbyLocs(5)).find(l => /gangplank/i.test(l.name)); if (!on) throw new Error('no gangplank'); await use(on.id, 'the gangplank', () => me().level > 0); }
        if (!under()) await use(LOC.hatch, 'the hatch', under);
    }

    if (process.env.STEP === 'go' && !onCrandor()) await kit();
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        oziach: async () => { await go(AT.oziach, 'Oziach'); for (const part of [/first piece/i, /second piece/i, /third piece/i, /antidragon shield/i]) await h.talk(/oziach/i, [part, /i'll try and get everything together/i]); },
        shield: async () => { await tele('lumbridge'); await go(AT.castle, 'the castle stairs'); await h.climb('up', /^staircase$/i); await go(AT.duke, 'the Duke'); await talk(NPC.duke, 'the Duke', [/seek a shield that will protect me/i]); },
        wormbrain: async () => {
            if (!near(AT.jail, 250)) await tele('falador');
            await go(AT.jail, 'the jail', 1); const drop = () => sdk.getGroundItems().find(g => g.id === ITEM.part2);
            for (let i = 0; i < 40 && !drop(); i++) { const w = sdk.getNearbyNpcs().find(n => n.id === NPC.wormbrain && n.hp !== 0); if (w) await bot.castSpell(w, Spells.WIND_STRIKE); await sdk.waitForTicks(3); }
            for (let i = 0; i < 4 && !held(ITEM.part2); i++) { const p = drop(); if (p) await sdk.sendSpellOnGroundItem(p.x, p.z, p.id, TELEGRAB); await sdk.waitForCondition(() => held(ITEM.part2), 8_000).catch(() => {}); }
        },
        oracle: async () => { if (!near(AT.oracle, 200)) await tele('falador'); await go(AT.oracle, 'the Oracle'); await talk(NPC.oracle, 'the Oracle', [/seek a piece of the map/i]); },
        door: async () => { await supplies(); await mine(true); await go(AT.magicDoor, 'the magic door', 0); await use(LOC.door, 'the magic door', () => me().worldX >= 3051); await go(AT.chest, 'the chest', 1); await chest(2587, ITEM.part3); await tele('falador'); },
        maze: async () => {
            await tele('falador'); if (!held(ITEM.mazeKey)) throw new Error("no key to Melzar's Maze");
            await go(AT.maze, 'the maze', 0); await use(LOC.mazeDoor, 'the maze door', () => me().worldX < AT.maze.x, [], ITEM.mazeKey);
            await keeper('rat'); await ladder(LOC.up, { x: 2927, z: 3256 }, 'the ladder up'); await keeper('ghost'); await ladder(LOC.up, { x: 2935, z: 3254 }, 'the second ladder up'); await keeper('skeleton');
            await ladder(LOC.down, { x: 2939, z: 3240 }, 'the ladder down'); await ladder(LOC.down, { x: 2938, z: 3240 }, 'the second ladder down'); await ladder(LOC.cellar, { x: 2933, z: 3240 }, 'the cellar ladder');
            await keeper('zombie'); await keeper('Melzar'); await keeper('demon'); await chest(2603, ITEM.part1); await tele('falador');
        },
        ship: async () => { await go(AT.klarense, 'Klarense'); await talk(NPC.klarense, 'Klarense', [/i don't suppose i could buy it/i, /yep, sounds good/i]); },
        repair: async () => {
            if (count(ITEM.plank) < 3) {
                await tele('camelot'); await q.pack(AT.seers, [[ITEM.nails, 12], [ITEM.hammer, 1], [ITEM.coins, 1000], [ITEM.law, 6], [ITEM.air, 30], [ITEM.water, 3], [ITEM.fire, 1], [ITEM.earth, 1], [ITEM.shark, 12]], [ITEM.part1, ITEM.part2, ITEM.part3, ITEM.map, ITEM.shield]);
                for (let i = 0; i < 40 && count(ITEM.plank) < 3; i++) {
                    await go(AT.planks, 'the planks', 3); const g = sdk.getGroundItems().filter(g => g.id === ITEM.plank).sort((a, b) => a.distance - b.distance)[0];
                    if (g) await bot.pickupItem(g); else await sdk.waitForTicks(10);
                }
                if (count(ITEM.plank) < 3) throw new Error(`only ${count(ITEM.plank)} planks`);
                await tele('falador');
            }
            await board();
            for (let i = 3; i > 0; i--) await use(LOC.holes, 'the hole', () => count(ITEM.plank) < i, [], ITEM.plank);
            await q.listen(() => false); await tele('falador');
        },
        ned: async () => {
            if (!held(ITEM.map)) await q.mix(ITEM.part1, ITEM.part2, ITEM.map);
            await go(AT.ned, 'Ned', 3); await talk(NPC.ned, 'Ned', [/could you take me to the island of crandor/i, /take me to crandor/i]); await q.listen(() => false);
        },
        sail: async () => {
            if (me().level === 0) { await tele('lumbridge'); await q.pack(AT.draynor, [[ITEM.law, 3], [ITEM.air, 9], [ITEM.earth, 3], [ITEM.shield, 1], [ITEM.shark, 20]]); }
            await board(); await h.talk(/^ned$/i, [/yep lets go/i]); await sdk.waitForCondition(() => onCrandor(), 30_000).catch(() => {}); await q.listen(() => false);
        },
        elvarg: async () => {
            if (!onCrandor()) throw new Error(`the ship is wrecked and this is not Crandor: ${h.pos()}`);
            if (held(ITEM.shield)) await bot.equipItem(slot(ITEM.shield)!);
            if (!under()) { await go(AT.rock, 'the rock opening', 1); await use(LOC.rock, 'the rock opening', under); }
            await q.eat(80); await go(AT.gate, "Elvarg's gate", 0);
            for (let i = 0; i < 5 && !sdk.isPrayerActive('protect_from_melee'); i++) { await sdk.sendTogglePrayer('protect_from_melee'); await sdk.waitForTicks(2); }
            await use(LOC.gate, "Elvarg's gate", () => me().worldX > AT.gate.x);
            const over = () => h.messages().some(m => /quest complete/i.test(m));
            await q.fight(NPC.elvarg, 'Elvarg', over); await sdk.waitForTicks(5); await h.chat(); await bot.closeInterface(); await tele('lumbridge');
        },
    });
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
