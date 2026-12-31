import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Clock Tower, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/clock_tower.ts
const JOURNAL = 7353, KOJO = 223, GLOVES = 1580, POISON = 24;
const LOC = { ladderDown: 1754, ladderUp: 1755, lever: 33, ratGate: 39, secretWall: 1586, trough: 40, stairs: [1738, 1739, 1740] };
export const AT = { seers: { x: 2726, z: 3491 }, kojo: { x: 2569, z: 3248 }, tower: { x: 2565, z: 3242 }, blueLadder: { x: 2620, z: 3261 }, blueWall: { x: 2576, z: 9631 }, stairs: { x: 2571, z: 3241 }, poison: { x: 2564, z: 9662 }, lever: { x: 2591, z: 9660 }, cage: { x: 2585, z: 9656 }, ratGate: { x: 2580, z: 9656 } };
type Cog = { id: number; at: Pt; pole: number; to: Pt; floor: number };
/** Each colour's cog in the cellar, and its broken spindle. Floor -1 is the cellar itself. */
export const COGS: Record<'red' | 'blue' | 'black' | 'white', Cog> = {
    red: { id: 23, at: { x: 2583, z: 9613 }, pole: 29, to: { x: 2568, z: 3244 }, floor: 0 },
    blue: { id: 22, at: { x: 2574, z: 9633 }, pole: 32, to: { x: 2568, z: 3240 }, floor: 1 },
    black: { id: 21, at: { x: 2613, z: 9639 }, pole: 30, to: { x: 2570, z: 9641 }, floor: -1 },
    white: { id: 20, at: { x: 2577, z: 9655 }, pole: 31, to: { x: 2566, z: 3241 }, floor: 2 },
};
type Step = 'start' | 'reward' | keyof typeof COGS;
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/claim my reward/i.test(text)) return 'reward';
    const cog = text.match(/haven't placed the (red|blue|black|white) cog/i)?.[1];
    if (cog) return cog.toLowerCase() as Step;
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, near, slot, held, go, use, tele, listen } = q;
    const cellar = () => me().worldZ > 6000;
    async function up() { if (!cellar()) return; await go({ x: 2566, z: 9641 }, 'the ladder up', 1); await use(LOC.ladderUp, 'the ladder up', () => !cellar()); }
    async function floor(n: number) {
        if (n < 0) { if (!cellar()) { await floor(0); await go(AT.tower, 'the tower', 1); await use(LOC.ladderDown, 'the cellar ladder', cellar); } return; }
        await up();
        while (me().level !== n) {
            const from = me().level; if (!from) await go(AT.stairs, 'the stairs', 1);
            await use(LOC.stairs[from]!, 'the stairs', () => me().level !== from, [], undefined, from === 1 ? (n > from ? 2 : 3) : 1);
        }
    }
    async function kojo() {
        await floor(0);
        if (!near(AT.kojo, 150)) await tele('camelot');
        await go(AT.kojo, 'Brother Kojo', 2); await q.talk(KOJO, 'Brother Kojo', [/what can I do/i]); await listen(() => false);
    }
    const bring = (c: Cog) => async () => {
        if (!held(c.id)) {
            const other = Object.values(COGS).find(o => o.id !== c.id && held(o.id)); if (other) await sdk.sendDropItem(slot(other.id)!.slot);   // one at a time
            if (c.id === COGS.blue.id) {   // a tunnel of its own from the east, with a hidden wall at the end
                const inside = () => me().worldX < 2576 && me().worldZ > 9629;
                if (!inside()) {
                    if (cellar() && me().worldX < 2576) await use(LOC.ladderUp, 'the nearest ladder', () => !cellar());
                    if (!cellar()) { await go(AT.blueLadder, 'the blue tunnel', 1); await use(LOC.ladderDown, 'the ladder', cellar); }
                    await go(AT.blueWall, 'the hidden wall', 0); await use(LOC.secretWall, 'the hidden wall', inside);
                }
            } else await floor(-1);
            if (c.id === COGS.white.id) {   // behind the rats' cage
                if (!held(POISON)) await q.pickUp(POISON, AT.poison, 'the rat poison');
                const caged = () => near({ x: 2589, z: 9656 }, 5) && me().worldZ < 9659;
                for (let i = 0; i < 4 && !caged(); i++) {
                    if (!near(AT.lever, 6)) await go(AT.lever, 'the lever', 2);
                    const l = (await sdk.scanNearbyLocs(14)).find(l => l.id === LOC.lever); if (l) { await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForTicks(9); }   // once: a second pull shuts it
                    await sdk.sendWalk(2594, 9657); await sdk.waitForTicks(9);   // the path finder will not pass a gate that has swung away
                }
                if (!caged()) throw new Error(`not in the rats' cage: ${q.last()}`);
                await go(AT.cage, "the rats' cage", 1);
                await use(LOC.trough, 'the food trough', () => !held(POISON), [], POISON); await sdk.waitForTicks(6);
                await go(AT.ratGate, 'the rat gate', 0); await use(LOC.ratGate, 'the rat gate', () => me().worldX < 2579);
            }
            await q.pickUp(c.id, c.at, 'the cog');
            if (c.id === COGS.blue.id || c.id === COGS.white.id) await use(LOC.ladderUp, 'the nearest ladder', () => !cellar());
        }
        await floor(c.floor);
        await go(c.to, 'the spindle', 1); await use(c.pole, 'the spindle', () => !held(c.id), [], c.id);
    };
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        async start() { await tele('camelot'); await q.pack(AT.seers, [[GLOVES, 1], [563, 2], [556, 10], [385, 5]]); await q.dress(); await q.dress([GLOVES]); await kojo(); },
        reward: kojo,
        red: bring(COGS.red), blue: bring(COGS.blue), black: bring(COGS.black), white: bring(COGS.white),
    });
}, { timeout: 90 * 60_000 });
if (import.meta.main) await main();
