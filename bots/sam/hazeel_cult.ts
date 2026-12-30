import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Hazeel Cult on the Carnilleans' side, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/hazeel_cult.ts
const JOURNAL = 7362;
const ITEM = { shark: 385, air: 556, law: 563, coins: 995, armour: 2405 };
const NPC = { ceril: 885, alomone: 891, clivet: 893 };
const LOC = { stairs: 1722, stairsTop: 1723, raft: 2849, shut: 2850, open: 2851, cave: 2852, caveStairs: 2853 };
const AT = { seers: { x: 2724, z: 3493 }, ceril: { x: 2566, z: 3271 }, study: { x: 2572, z: 3268 }, cave: { x: 2585, z: 3232 }, clivet: { x: 2568, z: 9682 }, raft: { x: 2567, z: 9681 }, raftBack: { x: 2606, z: 9692 }, alomone: { x: 2609, z: 9671 } };
/** The five sewer valves in order, [loc id, x, z, stand x, stand z, option]: right, right, left, right, right carries the raft to the hideout. */
const VALVES = [[2844, 2562, 3247, 2562, 3248, 2], [2845, 2572, 3263, 2572, 3262, 2], [2846, 2585, 3245, 2585, 3246, 1], [2847, 2597, 3263, 2597, 3262, 2], [2848, 2609, 3243, 2609, 3244, 2]] as const;

export type Step = 'start' | 'clivet' | 'hideout' | 'armour' | 'proof';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/find some evidence/i, 'proof'], [/I should return Ceril's armour/i, 'armour'], [/need to find a way to follow/i, 'hideout'], [/told me a pack of lies|who were responsible live in a cave/i, 'clivet'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, near, held, go, use, talk, tele } = q;
    const under = () => me().worldZ > 9000, across = () => under() && me().worldX > 2595 && me().worldZ < 9700;
    const down = async () => { if (!under()) { await go(AT.cave, 'the cave', 1); await use(LOC.cave, 'the cave', under); } };
    async function up() {
        if (across()) { await go(AT.raftBack, 'the raft back', 1); await use(LOC.raft, 'the raft back', () => !across()); }
        if (under()) { await go({ x: 2570, z: 9682 }, 'the cave stairs', 1); await use(LOC.caveStairs, 'the cave stairs', () => !under()); }
    }
    async function study() {
        await up();
        if (!me().level) { await go(AT.ceril, "Ceril's house", 2); await use(LOC.stairs, 'the stairs', () => me().level === 1); }
        await go(AT.study, 'the study', 1);
    }
    /** He leaves the armour where he falls. */
    async function slay() {
        for (let i = 0; i < 3 && !held(ITEM.armour); i++) {
            await go(AT.alomone, 'Alomone', 2);
            if (!sdk.getGroundItems().some(g => g.id === ITEM.armour)) {
                await talk(NPC.alomone, 'Alomone').catch(() => {});   // he may be fighting already
                await q.fight(NPC.alomone, 'Alomone', () => sdk.getGroundItems().some(g => g.id === ITEM.armour));
            }
            const g = sdk.getGroundItems().find(g => g.id === ITEM.armour); if (g) await bot.pickupItem(g);
        }
        if (!held(ITEM.armour)) throw new Error(`no armour: ${q.last()}`);
    }
    const hideout = async () => {
        if (across()) return;
        await up();
        for (const [id, x, z, sx, sz, op] of VALVES) {
            await go({ x: sx, z: sz }, 'a sewer valve', 1);
            await sdk.sendInteractLoc(x, z, id, op); await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {});
            if (!sdk.getState()!.dialog.isOpen) throw new Error(`valve ${id} would not turn: ${q.last()}`);
            await q.listen(() => false);
        }
        await down(); await go(AT.raft, 'the raft', 1); await use(LOC.raft, 'the raft', across);
    };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (!near(AT.seers, 40)) await tele('camelot');
            await q.pack(AT.seers, [[ITEM.coins, 100], [ITEM.law, 3], [ITEM.air, 20], [ITEM.shark, 12]]);
            await go(AT.ceril, 'Sir Ceril'); await talk(NPC.ceril, 'Sir Ceril', [/What's wrong/i, /happy to help/i]);
        },
        clivet: async () => { await down(); await go(AT.clivet, 'Clivet'); await talk(NPC.clivet, 'Clivet', [/What do you mean/i, /never help you/i]); await q.listen(() => false); },
        hideout: async () => { await hideout(); await slay(); },
        armour: async () => { if (!held(ITEM.armour)) { await hideout(); await slay(); } await study(); await talk(NPC.ceril, 'Sir Ceril'); await q.listen(() => false); await bot.closeInterface(); },
        proof: async () => {
            await study();
            const c = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.shut);
            if (c) { await sdk.sendInteractLoc(c.x, c.z, c.id, 1); await sdk.waitForTicks(3); }
            await sdk.sendInteractLoc(2573, 3267, LOC.open, 1); await sdk.waitForTicks(3); await q.listen(() => false); await sdk.waitForTicks(5);
        },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
