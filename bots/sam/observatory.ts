import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Observatory Quest, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/observatory.ts
const JOURNAL = 7371;
const ITEM = { seaweed: 401, air: 556, fire: 554, earth: 557, law: 563, coins: 995, shark: 385, key: 601, mould: 602, lens: 603, plank: 960, glass: 1775, ash: 1781, sand: 1783, bronze: 2349 };
const NPC = { professor: 488 };
const LOC = { down: 2187, up: 2188, domeUp: 2189, shut: 2197, open: 2198, gate: 2199, telescope: 2210, sack: 2212, range: 2728, furnace: 2781 };
const AT = {
    seers: { x: 2724, z: 3493 }, shantay: { x: 3304, z: 3123 }, seaweed: { x: 2712, z: 3732 }, planks: { x: 2554, z: 3574 }, sand: { x: 2461, z: 3178 }, range: { x: 2444, z: 3188 }, furnace: { x: 2600, z: 3310 },
    professor: { x: 2439, z: 3187 }, ladder: { x: 2443, z: 3191 }, chest: { x: 2427, z: 9419 }, gate: { x: 2391, z: 9458 }, sack: { x: 2390, z: 9455 }, up: { x: 2420, z: 9459 }, domeUp: { x: 2422, z: 9439 }, telescope: { x: 2440, z: 3160 },
};

export type Step = 'start' | 'planks' | 'bronze' | 'glass' | 'mould' | 'lens' | 'telescope';
/** Parts handed in stay listed above the next one, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/has gone ahead to the/i, 'telescope'], [/wants me to\W+create the/i, 'lens'], [/1 lens mould/i, 'mould'], [/1 molten glass/i, 'glass'], [/1 bronze bar/i, 'bronze'], [/3 wooden planks/i, 'planks'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, go, use, talk, tele } = q;
    const under = () => me().worldZ > 9000, planks = () => sdk.getInventory().filter(i => i.id === ITEM.plank).length;
    const professor = async (answers: RegExp[] = []) => { if (under()) await up(); await go(AT.professor, 'the professor'); await talk(NPC.professor, 'the professor', answers); };
    async function up() {
        if (me().worldZ < 9457 && near(AT.sack, 8)) await use(LOC.gate, 'the gate back', () => me().worldZ > 9457);
        await go(AT.up, 'the ladder up', 1); await use(LOC.up, 'the ladder up', () => !under());
    }
    const down = async () => { if (!under()) { await go(AT.ladder, 'the ladder', 1); await use(LOC.down, 'the ladder', under); } };

    async function needPlanks() {
        for (let i = 0; i < 40 && planks() < 3; i++) {
            await go(AT.planks, 'the planks', 3);
            const g = sdk.getGroundItems().filter(g => g.id === ITEM.plank).sort((a, b) => a.distance - b.distance)[0];
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(10);
        }
        if (planks() < 3) throw new Error(`only ${planks()} planks: ${q.last()}`);
    }
    async function needBronze() {
        if (held(ITEM.bronze)) return;
        await tele('lumbridge'); await q.buy(ITEM.bronze, 1, AT.shantay, /^shantay$/i, /^bronze bar$/i); await tele('camelot');
    }
    async function needGlass() {
        if (held(ITEM.glass)) return;
        if (!held(ITEM.ash) && !held(ITEM.seaweed)) await q.pickUp(ITEM.seaweed, AT.seaweed, 'seaweed', 3);
        if (planks() < 3 && !given) await needPlanks();   // on the way
        if (!held(ITEM.sand)) await q.pickUp(ITEM.sand, AT.sand, 'the bucket of sand');
        if (!held(ITEM.ash)) { await go(AT.range, 'the range', 1); await use(LOC.range, 'the range', () => held(ITEM.ash), [], ITEM.seaweed); }
        await go(AT.furnace, 'the furnace', 1); await use(LOC.furnace, 'the furnace', () => held(ITEM.glass), [], ITEM.sand);
    }
    async function needMould() {
        if (held(ITEM.mould)) return;
        await down();
        if (!held(ITEM.key)) {
            await go(AT.chest, 'the key chest', 1);
            for (let i = 0; i < 6 && !held(ITEM.key); i++) {
                const c = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.shut || l.id === LOC.open);
                if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, c.id === LOC.open ? 2 : 1);
                await sdk.waitForTicks(4); await h.chat();
            }
        }
        await go(AT.gate, 'the kitchen gate', 0); await use(LOC.gate, 'the kitchen gate', () => me().worldZ <= 9457, [], held(ITEM.key) ? ITEM.key : undefined);
        await q.listen(() => false); await use(LOC.sack, 'the sack', () => held(ITEM.mould));
    }

    let given = false;   // planks already handed in
    await q.follow<Step>(async () => { const step = readJournal(await q.journal(JOURNAL)); given = step !== 'start' && step !== 'planks'; return step; }, {
        start: async () => {
            if (!near(AT.seers, 40)) await tele('camelot');
            await q.pack(AT.seers, [[ITEM.coins, 500], [ITEM.law, 6], [ITEM.air, 30], [ITEM.fire, 2], [ITEM.earth, 2], [ITEM.shark, 6]], [ITEM.bronze, ITEM.plank, ITEM.glass]);
            await needBronze(); await needGlass(); await needPlanks();
            await professor([/look through that telescope/i, /Sounds interesting/i]);
        },
        planks: async () => { await needPlanks(); await professor(); },
        bronze: async () => { await needBronze(); await professor(); },
        glass: async () => { await needGlass(); await professor(); },
        mould: async () => { await needMould(); await professor(); },
        lens: async () => { if (!held(ITEM.lens)) { if (!held(ITEM.mould)) await needMould(); if (!held(ITEM.glass)) await needGlass(); await q.mix(ITEM.glass, ITEM.mould, ITEM.lens); } await professor(); },
        telescope: async () => {
            if (!near(AT.telescope, 6)) { await down(); await go(AT.domeUp, 'the dome ladder', 1); await use(LOC.domeUp, 'the dome ladder', () => !under()); }
            await go(AT.telescope, 'the telescope', 1); await sdk.sendInteractLoc(2440, 3157, LOC.telescope, 1); await sdk.waitForTicks(8);
            await q.listen(() => false, [/I can see a constellation/i]); await bot.closeInterface();
        },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
