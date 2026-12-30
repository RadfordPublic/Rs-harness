import { runScript } from '../../sdk/runner';
import { router, spot as p, type Crossing, type Spot } from '../shared/route';
import { AT, CROSSINGS, ITEM, LOC as PASS, PITS, passing, safe } from './underground_pass';

// Regicide, only as far as clue 3564 needs: into the elf lands and up to Lord Iorwerth, with the clue in his pack. clue.ts takes it from there.
// The king's messenger comes 4 to 12 minutes after a login, so log in again after Underground Pass, then run this.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/regicide.ts
//   status  read the journal and say what comes next      go  carry on to Lord Iorwerth

export const LOC = { templeDoor: 3333, well: 4004, templeExit: 4007, pit: 3925, spring: 3922, log: 3931 };
export const CLUE = 3564, BOX = 3565, IORWERTH = 1182, JOURNAL = 8576, CAMP = p(2204, 3252);
/** Jumped by the edge he stands at. Clicking the far edge walks him into the pit. */
const pit = (x: number): Crossing[] => [{ id: LOC.pit, x, z: 3204, a: p(x, 3205), b: p(x, 3201), oneWay: true }, { id: LOC.pit, x, z: 3202, a: p(x, 3201), b: p(x, 3205), oneWay: true }];
/** Through the Pass, Iban's old temple, the Well of Voyage and the forest. The undergrowth shortcuts open only later in the quest. */
export const WEST: Crossing[] = [
    ...CROSSINGS.map(c => c.id === PASS.pipe ? { ...c, b: p(2387, 9605) } : c),
    { id: PASS.well, x: 2416, z: 9674, a: p(2415, 9674), b: p(2423, 9660), oneWay: true },
    { id: LOC.templeDoor, x: 2143, z: 4648, a: p(2145, 4648, 1), b: p(2014, 4712, 1), oneWay: true },   // the other half drops him in rubble
    { id: LOC.well, x: 2008, z: 4711, a: p(2010, 4711, 1), b: p(2343, 9622), oneWay: true },
    { id: LOC.templeExit, x: 2312, z: 9623, a: p(2314, 9623), b: p(2312, 3216), oneWay: true },
    ...pit(2267), { id: LOC.spring, x: 2235, z: 3181, a: p(2238, 3181), b: p(2234, 3181) },
    ...pit(2209), { id: LOC.log, x: 2201, z: 3237, a: p(2202, 3237), b: p(2196, 3237), oneWay: true },
];
export const TRAPS = ['2236,3181', '2237,3181', '2200,3169', '2201,3169', '2251,3168', '2252,3168', '2215,3154', '2215,3155', '2220,3153', '2220,3154'];
export const inPit = (s: Spot) => [2209, 2267].some(x => Math.abs(s.x - x) < 2) && Math.abs(s.z - 3203) < 2;
export const forest = (s: Spot) => !s.l && s.x >= 2176 && s.x < 2368 && s.z >= 3136 && s.z < 3264;
export const temple = (s: Spot) => !!s.l && s.x >= 1984 && s.x < 2048 && s.z >= 4672 && s.z < 4736;
export const west = router(WEST, s => safe(s) || temple(s) || (forest(s) && !inPit(s) && !TRAPS.includes(`${s.x},${s.z}`)));

/** From anywhere outside to past the first bridge of the Pass, with `extra` in the pack. Does nothing when he is already on his way. */
export async function intoTheWest(q: ReturnType<typeof passing>, extra: [number, number, boolean?][] = []) {
    if (!PITS.some(pit => q.near(pit, 3)) && !west(q.here(), CAMP)) { await q.pack(extra); await q.enter(); }
    if (!q.held(ITEM.plank) && west(q.here(), AT.plank)) { await q.room(3); await q.pickUpPlank(); }   // room for Koftik's cloth, the lit arrow and the plank; past the well there is no way back to it
}

export type Step = 'wait' | 'king' | 'west';
export function readJournal(text: string): Step {
    if (/will send word when I can start|I can start this quest/i.test(text)) return 'wait';
    if (/King Lathas has asked me/i.test(text)) return 'west';
    if (/A courier has given me a message/i.test(text)) return 'king';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = passing(bot, sdk, west), { h, held, journal } = q;
    const step = readJournal(await journal(JOURNAL));
    console.log(`next: ${step} | ${h.pos()} hp ${q.me().hp}`);
    if ((process.env.STEP ?? 'status') !== 'go') return;
    if (step === 'wait') {
        for (let t = 0; readJournal(await journal(JOURNAL)) === 'wait'; t++) {
            if (t > 30) throw new Error('no messenger from the king: log in again');
            await sdk.waitForCondition(s => s.dialog.isOpen, 30_000).then(() => h.chat(), () => {});
        }
        console.log('the messenger came');
    }
    if (readJournal(await journal(JOURNAL)) === 'king') { await q.seeKing(); await sdk.waitForTicks(4); await h.chat(); await h.climb('down'); }
    await intoTheWest(q, [[CLUE, 1], [BOX, 1, false]]);
    if (!held(CLUE)) throw new Error('the clue is not in his pack');
    await q.travel(CAMP, 'Lord Iorwerth', 3);
    await h.chat();
    if (!sdk.getNearbyNpcs().some(n => n.id === IORWERTH)) throw new Error('Lord Iorwerth is not there');
    await q.room(1);   // for the puzzle box
    console.log(`READY FOR THE CLUE | ${h.pos()} hp ${q.me().hp}`);
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
