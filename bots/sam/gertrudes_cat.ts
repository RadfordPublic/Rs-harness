import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Gertrude's Cat, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/gertrudes_cat.ts
const JOURNAL = 7360;
const ITEM = { raw: 327, shark: 385, air: 556, fire: 554, law: 563, coins: 995, sardine: 1552, kittens: 1554, doogle: 1573, bucket: 1925, milk: 1927 };
const NPC = { cow: 81, cat: 759, mew: 767, gertrude: 780, shilop: 781 };
const LOC = { fence: 2618, ladderTop: 1746, ladder: 1747 };
const AT = {
    varrock: { x: 3185, z: 3436 }, gertrude: { x: 3151, z: 3411 }, doogle: { x: 3152, z: 3401 }, boys: { x: 3221, z: 3433 }, sarim: { x: 3014, z: 3224 }, store: { x: 3212, z: 3247 }, cows: { x: 3257, z: 3275 },
    fence: { x: 3305, z: 3492 }, ladder: { x: 3310, z: 3508 },
};
/** The kittens are in one of these six, picked when Fluffs is fed. */
const CRATES = [[3307, 3507], [3303, 3506], [3311, 3511], [3305, 3500], [3310, 3499], [3298, 3514]] as const;

export type Step = 'start' | 'boys' | 'milk' | 'sardine' | 'kittens' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/She ran off home/i, 'finish'], [/sardine/i, 'kittens'], [/get her to follow me home/i, 'sardine'], [/go to their play area/i, 'milk'], [/speak to Shilop and Wilough/i, 'boys'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, near, held, slot, go, use, talk, tele } = q;
    const npc = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
    async function give(item: number, id: number, who: string) {
        for (let i = 0; i < 6 && held(item); i++) {
            const n = npc(id); if (n) await sdk.sendUseItemOnNpc(slot(item)!.slot, n.index);
            await q.listen(() => !held(item));
        }
        if (held(item)) throw new Error(`could not use item ${item} on ${who}: ${q.last()}`);
        await sdk.waitForTicks(12);   // the cat takes her time
    }
    /** Milk, and a raw sardine rubbed with doogle leaves. */
    async function treats() {
        if (held(ITEM.milk) && held(ITEM.sardine)) return;
        if (!near({ x: 2757, z: 3478 }, 40)) await tele('camelot');
        await q.pack({ x: 2724, z: 3493 }, [[ITEM.coins, 400], [ITEM.law, 6], [ITEM.air, 30], [ITEM.fire, 4], [555, 2], [557, 2], [ITEM.shark, 6]], [ITEM.milk, ITEM.sardine, ITEM.raw, ITEM.doogle]);
        if (!held(ITEM.sardine) && !held(ITEM.raw)) { await tele('falador'); await q.buy(ITEM.raw, 1, AT.sarim, /gerrant/i, /^raw sardine$/i); }
        if (!held(ITEM.milk)) {
            await tele('lumbridge'); await q.buy(ITEM.bucket, 1, AT.store, /shop (keeper|assistant)/i, /^bucket$/i);
            await go(AT.cows, 'the cows'); await give(ITEM.bucket, NPC.cow, 'the cow');
        }
        await tele('varrock');
        if (!held(ITEM.sardine)) { await q.pickUp(ITEM.doogle, AT.doogle, 'doogle leaves', 1); await q.mix(ITEM.doogle, ITEM.raw, ITEM.sardine); }
    }
    const inYard = () => me().worldZ >= 3493 && me().worldX > 3290 && me().worldX < 3325 && me().worldZ < 3525;
    async function yard(level: 0 | 1) {
        if (!inYard()) { await go(AT.fence, 'the broken fence', 0); await use(LOC.fence, 'the broken fence', inYard); }
        if (me().level !== level) { if (!me().level) await go(AT.ladder, 'the ladder', 1); await use(level ? LOC.ladder : LOC.ladderTop, 'the ladder', () => me().level === level); }
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await treats(); await go(AT.gertrude, 'Gertrude'); await talk(NPC.gertrude, 'Gertrude', [/I suppose I could/i]); },
        boys: async () => { await go(AT.boys, 'the boys'); await talk(NPC.shilop, 'Shilop', [/What will make you tell me/i, /I'll pay/i]); },
        milk: async () => { if (!inYard()) await treats(); await yard(1); await give(ITEM.milk, NPC.cat, 'Fluffs'); },
        sardine: async () => { await yard(1); await give(ITEM.sardine, NPC.cat, 'Fluffs'); },
        kittens: async () => {
            if (!held(ITEM.kittens)) {
                await yard(0);
                for (const [x, z] of CRATES) {
                    if (held(ITEM.kittens)) break;
                    await go({ x, z }, 'a crate', 1);
                    const mew = sdk.getNearbyNpcs().find(n => n.id === NPC.mew && n.x === x && n.z === z) ?? npc(NPC.mew);
                    if (mew) await sdk.sendInteractNpc(mew.index, 1);
                    await sdk.waitForTicks(8); await q.listen(() => held(ITEM.kittens));
                }
                if (!held(ITEM.kittens)) throw new Error(`no kittens: ${q.last()}`);
            }
            await yard(1); await give(ITEM.kittens, NPC.cat, 'Fluffs');
        },
        finish: async () => { if (inYard()) await tele('varrock'); await go(AT.gertrude, 'Gertrude'); await talk(NPC.gertrude, 'Gertrude'); await sdk.waitForTicks(10); },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
