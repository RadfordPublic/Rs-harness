import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';

// Jungle Potion, start to finish: five herbs for Trufitus, one at a time. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/jungle_potion.ts      without STEP it only says what comes next
const JOURNAL = 7365, TRUFITUS = 740, SHARK = 385, COINS = 995, LAW = 563, AIR = 556;
const LOC = { caveIn: 2584, caveOut: 2585 };
const AT = { bank: { x: 2655, z: 3283 }, trufitus: { x: 2808, z: 3086 }, cave: { x: 2824, z: 3120 }, caveOut: { x: 2830, z: 9521 } };
/** The herb he picks (it has to be cleaned: the next item number), what it grows on, and where. */
export const HERBS = {
    snakeweed: { dirty: 1525, loc: 2575, at: { x: 2762, z: 3013 } },
    ardrigal: { dirty: 1527, loc: 2577, at: { x: 2871, z: 3117 } },
    sitofoil: { dirty: 1529, loc: 2579, at: { x: 2790, z: 3047 } },
    volenciamoss: { dirty: 1531, loc: 2581, at: { x: 2850, z: 3034 } },
    roguespurse: { dirty: 1533, loc: 2583, at: { x: 2851, z: 9477 } },
};
type Herb = keyof typeof HERBS;
export function readJournal(text: string): 'start' | Herb | 'finish' | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/I should speak to Trufitus/i.test(text)) return 'finish';
    const herb = text.match(/I need to (?:pick some fresh|give the) (snake ?weed|ardrigal|sito foil|volencia moss|rogues? purse)/i)?.[1];
    if (herb) return herb.toLowerCase().replace('rogue ', 'rogues ').replace(' ', '') as Herb;
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, slot, held, go, use, talk } = q;
    const under = () => me().worldZ > 6000, onKaramja = () => under() || me().worldX > 2740 && me().worldZ < 3240;
    async function cross() {
        if (onKaramja()) return;
        if (me().worldX > 2800 || me().worldX < 2300) await q.tele('camelot');
        await q.pack(AT.bank, [[COINS, 2000], [LAW, 5], [AIR, 30], [SHARK, 12]]); await q.dress();
        await go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne);
    }
    async function bring(herb: Herb) {
        const { dirty, loc, at } = HERBS[herb], clean = dirty + 1;
        await cross();
        if (!held(dirty) && !held(clean)) {
            if (herb === 'roguespurse' && !under()) { await go(AT.cave, 'the cave', 1); await use(LOC.caveIn, 'the cave', under, [/enter the cave/i], undefined, 2); }
            await go(at, herb, 2); await use(loc, herb, () => held(dirty), [], undefined, 2);
        }
        for (let i = 0; i < 4 && !held(clean); i++) { await sdk.sendUseItem(slot(dirty)!.slot); await sdk.waitForCondition(() => held(clean), 4_000).catch(() => {}); }
        if (!held(clean)) throw new Error(`could not clean the ${herb}`);
        if (under()) { await go(AT.caveOut, 'the way out', 1); await use(LOC.caveOut, 'the way out', () => !under()); }
        await go(AT.trufitus, 'Trufitus', 3); await talk(TRUFITUS, 'Trufitus', [/of course/i]);
    }
    const herbs = Object.fromEntries(Object.keys(HERBS).map(k => [k, () => bring(k as Herb)])) as Record<Herb, () => Promise<void>>;
    await q.follow<'start' | Herb | 'finish'>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await cross(); await go(AT.trufitus, 'Trufitus', 3); await talk(TRUFITUS, 'Trufitus', [/where is everyone/i, /how can I help/i, /just the challenge/i]); },
        ...herbs,
        finish: async () => { await cross(); await go(AT.trufitus, 'Trufitus', 3); await talk(TRUFITUS, 'Trufitus'); },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
