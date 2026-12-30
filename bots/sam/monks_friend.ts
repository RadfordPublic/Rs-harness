import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Monk's Friend, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/monks_friend.ts
const JOURNAL = 7369;
const ITEM = { blanket: 90, logs: 1511, jug: 1935, water: 1937, shark: 385, coins: 995, law: 563, air: 556 };
const NPC = { omad: 279, cedric: 280 };
const LOC = { ladder: 1765, cellarLadder: 1755, fountain: 879 };
const AT = { falador: { x: 2946, z: 3369 }, store: { x: 2957, z: 3387 }, fountain: { x: 2629, z: 3310 }, omad: { x: 2605, z: 3209 }, cedric: { x: 2614, z: 3258 }, stones: { x: 2561, z: 3220 }, blanket: { x: 2570, z: 9604 }, cellarLadder: { x: 2561, z: 9621 } };

export type Step = 'start' | 'blanket' | 'party' | 'cedric' | 'water' | 'wood' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/I should tell Brother Omad that/i, 'finish'], [/some wood for his cart/i, 'wood'], [/take him a jug of water/i, 'water'], [/I agreed to find Brother Cedric/i, 'cedric'],
        [/gave back the blanket/i, 'party'], [/I need to find a secret cave/i, 'blanket'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, go, use, talk } = q, below = () => me().worldZ > 6400;
    const omad = async (answers: RegExp[] = []) => { await go(AT.omad, 'Brother Omad'); await talk(NPC.omad, 'Brother Omad', answers); };
    const cedric = async (answers: RegExp[] = []) => { await go(AT.cedric, 'Brother Cedric'); await talk(NPC.cedric, 'Brother Cedric', answers); };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (me().worldX > 2850) {   // Falador is the place to start: it sells jugs
                await q.pack(AT.falador, [[ITEM.logs, 1], [ITEM.coins, 100], [ITEM.law, 1], [ITEM.air, 5], [ITEM.shark, 6]]);
                await q.buy(ITEM.jug, 1, AT.store, /shop ?keeper|shop assistant/i, /^jug$/i);
                await q.tele('camelot');
            }
            if (!held(ITEM.water)) { await go(AT.fountain, 'the fountain', 2); await use(LOC.fountain, 'the fountain', () => held(ITEM.water), [], ITEM.jug); }
            await omad([/Why can't you sleep/i, /Can I help at all/i]);
        },
        blanket: async () => {
            if (!held(ITEM.blanket)) {
                if (!below()) { await go(AT.stones, 'the ring of stones', 1); await sdk.waitForTicks(10); await use(LOC.ladder, 'the hidden ladder', below); }
                await q.pickUp(ITEM.blanket, AT.blanket, 'the blanket', 1);
            }
            if (below()) { await go(AT.cellarLadder, 'the ladder', 1); await use(LOC.cellarLadder, 'the ladder', () => !below()); }
            await omad();
        },
        party: () => omad([/Who's Brother Cedric/i, /Where should I look/i]),
        cedric: () => cedric(),
        water: () => cedric([/Yes, I'd be happy to/i]),
        wood: () => cedric([/Yes, I'd be happy to/i]),
        finish: async () => { await omad(); await sdk.waitForTicks(20); },   // everyone dances first
    });
}, { timeout: 30 * 60_000 });

if (import.meta.main) await main();
