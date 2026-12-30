import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Ernest the Chicken, start to finish, with nothing but what lies around Draynor Manor. The journal and what the bot carries say what comes next.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/ernest.ts      any bot can do it
const JOURNAL = 7339;
const ITEM = { gauge: 271, food: 272, poison: 273, poisoned: 274, key: 275, tube: 276, can: 277, spade: 952 };
const NPC = { veronica: 285, oddenstein: 286 };
const LOC = { closet: 131, ladderUp: 132, ladderDown: 133, compost: 152, fountain: 153, bookcase: 155, wayOut: 160 };
const AT = {
    veronica: { x: 3110, z: 3331 }, hall: { x: 3108, z: 3356 }, poison: { x: 3097, z: 3366 }, spade: { x: 3120, z: 3359 }, bookcase: { x: 3098, z: 3358 }, ladder: { x: 3092, z: 3361 }, compost: { x: 3086, z: 3361 },
    fountain: { x: 3089, z: 3335 }, closet: { x: 3106, z: 3367 }, tube: { x: 3111, z: 3367 }, food: { x: 3108, z: 3356 }, oddenstein: { x: 3110, z: 3366 }, can: { x: 3092, z: 9755 }, ladderUp: { x: 3116, z: 9753 },
};

// The basement: 1-2-3 in the north from east to west, 7-8-9 in the south; 1 and 4 are one room with no wall between, called 4, and so are 7 and 8, called 7. Levers A-F are the bits of `down`; the rules are quest_haunted.rs2's.
type Room = { room: number; down: number };
type Move = { lever: number } | { door: number };
const LEVERS = [{ id: 146, room: 7, x: 3108, z: 9745 }, { id: 147, room: 7, x: 3118, z: 9752 }, { id: 148, room: 4, x: 3112, z: 9760 }, { id: 149, room: 4, x: 3108, z: 9767 }, { id: 150, room: 3, x: 3097, z: 9767 }, { id: 151, room: 3, x: 3096, z: 9765 }];
const DOORS: { id: number; x: number; z: number; rooms: [number, number]; open: (on: (l: string) => boolean) => boolean }[] = [
    { id: 137, x: 3105, z: 9765, rooms: [4, 2], open: on => !on('A') && !on('B') && on('D') && on('E') && on('F') },
    { id: 138, x: 3100, z: 9765, rooms: [2, 3], open: on => !on('B') && on('D') && on('F') },
    { id: 139, x: 3105, z: 9760, rooms: [4, 5], open: on => on('A') && on('B') && on('D') },
    { id: 140, x: 3100, z: 9760, rooms: [5, 6], open: on => on('D') },
    { id: 141, x: 3100, z: 9755, rooms: [7, 9], open: on => !on('E') && on('F') },
    { id: 142, x: 3102, z: 9763, rooms: [2, 5], open: on => !on('A') && !on('B') && on('C') && on('D') && !on('E') && on('F') },
    { id: 143, x: 3097, z: 9763, rooms: [3, 6], open: on => !on('B') && on('D') && !on('F') },
    { id: 144, x: 3108, z: 9758, rooms: [4, 7], open: on => on('A') && on('B') && !on('C') && !on('D') && !on('E') && !on('F') },
    { id: 145, x: 3102, z: 9758, rooms: [5, 7], open: on => !on('C') && on('D') || !on('A') && !on('B') && on('C') && on('D') && !on('E') && on('F') },
];
export const roomAt = (x: number, z: number) => z < 9758 ? x >= 3100 ? 7 : 9 : x >= 3105 ? 4 : (z >= 9763 ? 0 : 3) + (x >= 3100 ? 2 : 3);
/** The fewest lever pulls and doors from one room to another. */
export function plan(from: Room, to: number): Move[] {
    const seen = new Set([`${from.room},${from.down}`]);
    for (let queue: { at: Room; moves: Move[] }[] = [{ at: from, moves: [] }]; queue.length;) {
        const { at, moves } = queue.shift()!;
        if (at.room === to) return moves;
        const on = (l: string) => !!(at.down >> 'ABCDEF'.indexOf(l) & 1);
        const next: [Room, Move][] = [
            ...LEVERS.flatMap((l, i) => l.room === at.room ? [[{ room: at.room, down: at.down ^ 1 << i }, { lever: i }] as [Room, Move]] : []),
            ...DOORS.flatMap((d, i) => d.rooms.includes(at.room) && d.open(on) ? [[{ room: d.rooms[0] === at.room ? d.rooms[1] : d.rooms[0], down: at.down }, { door: i }] as [Room, Move]] : []),
        ];
        for (const [r, m] of next) if (!seen.has(`${r.room},${r.down}`)) { seen.add(`${r.room},${r.down}`); queue.push({ at: r, moves: [...moves, m] }); }
    }
    throw new Error(`no way from room ${from.room} to room ${to}`);
}

export type Step = 'start' | 'find' | 'parts';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/I need to bring Dr Oddenstein parts/i.test(text)) return 'parts';
    if (/I need to find Ernest/i.test(text)) return 'find';
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, held, go, use, talk } = q;
    const under = () => me().worldZ > 6000, secret = () => !under() && me().level === 0 && me().worldX < 3098 && me().worldX > 3089 && me().worldZ > 3353 && me().worldZ < 3364;
    /** Up the basement's ladder, which puts every lever back up. */
    async function climbOut() {
        if (roomAt(me().worldX, me().worldZ) !== 7) throw new Error('in the middle of the basement: teleport out first');
        await go(AT.ladderUp, 'the ladder', 1); await use(LOC.ladderUp, 'the ladder', () => !under());
    }
    async function floor(n: number) {
        if (under()) await climbOut();
        if (secret()) await use(LOC.wayOut, 'the lever to the manor', () => !secret());
        if (me().level === 0 && n > 0) await go(AT.hall, 'the manor', 3);
        for (let i = 0; i < 8 && me().level !== n; i++) await h.climb(me().level < n ? 'up' : 'down', /stair|ladder/i);
        if (me().level !== n) throw new Error(`stuck on floor ${me().level}`);
    }
    async function basement() {
        if (held(ITEM.can)) return;
        if (!under()) {
            await floor(0);
            await go(AT.bookcase, 'the bookcase', 1); await use(LOC.bookcase, 'the bookcase', secret);
            await use(LOC.ladderDown, 'the ladder', under);
        }
        // Climbing out puts every lever back up, whatever an earlier run left them at.
        await climbOut(); await use(LOC.ladderDown, 'the ladder', under);
        const at: Room = { room: 7, down: 0 };
        async function walk(to: number) {
            for (const m of plan(at, to)) {
                if ('lever' in m) {
                    const l = LEVERS[m.lever]!, name = 'ABCDEF'[m.lever]!, since = sdk.getState()!.gameMessages.length ? Math.max(...sdk.getState()!.gameMessages.map(g => g.tick)) : 0;
                    const dir = at.down >> m.lever & 1 ? 'up' : 'down', done = () => sdk.getState()!.gameMessages.some(g => g.tick > since && g.text.includes(`pull lever ${name} ${dir}`));
                    await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForCondition(done, 15_000).catch(() => {});
                    if (!done()) throw new Error(`lever ${name} would not go ${dir}: ${q.last()}`);
                    at.down ^= 1 << m.lever; console.log(`lever ${name} ${dir}`);
                } else {
                    const d = DOORS[m.door]!, room = d.rooms[0] === at.room ? d.rooms[1] : d.rooms[0], through = () => roomAt(me().worldX, me().worldZ) === room;
                    for (let i = 0; i < 3 && !through(); i++) { await sdk.sendInteractLoc(d.x, d.z, d.id, 1); await sdk.waitForCondition(through, 10_000).catch(() => {}); }
                    if (!through()) throw new Error(`the door from room ${at.room} to ${room} stays shut: ${q.last()}`);
                    at.room = room; console.log(`into room ${room}`);
                }
                await sdk.waitForTicks(2);
            }
        }
        await walk(9); await q.pickUp(ITEM.can, AT.can, 'the oil can');
        await walk(7); await climbOut();
    }
    async function gauge() {
        if (held(ITEM.gauge)) return;
        if (!held(ITEM.poisoned)) {
            if (!held(ITEM.food)) { await floor(1); await q.pickUp(ITEM.food, AT.food, 'the fish food', 3); }
            await floor(0);
            if (!held(ITEM.poison)) await q.pickUp(ITEM.poison, AT.poison, 'the poison', 3);
            await q.mix(ITEM.poison, ITEM.food, ITEM.poisoned);
        }
        await floor(0); await go(AT.fountain, 'the fountain', 2);
        await use(LOC.fountain, 'the fountain', () => !held(ITEM.poisoned), [], ITEM.poisoned); await sdk.waitForTicks(8);
        await use(LOC.fountain, 'the fountain', () => held(ITEM.gauge));
    }
    async function tube() {
        if (held(ITEM.tube)) return;
        await floor(0);
        if (!held(ITEM.key)) {
            if (!held(ITEM.spade)) await q.pickUp(ITEM.spade, AT.spade, 'the spade', 1);
            await go(AT.compost, 'the compost heap'); await use(LOC.compost, 'the compost heap', () => held(ITEM.key), [], ITEM.spade);
        }
        await go(AT.closet, 'the closet', 1); await use(LOC.closet, 'the closet', () => me().worldX >= 3108, [], ITEM.key);
        await q.pickUp(ITEM.tube, AT.tube, 'the rubber tube', 1);
        await use(LOC.closet, 'the closet', () => me().worldX <= 3107, [], ITEM.key);
    }
    const oddenstein = async () => { await floor(2); await go(AT.oddenstein, 'Professor Oddenstein', 3); await talk(NPC.oddenstein, 'Professor Oddenstein', [/a guy called Ernest/i, /change him back/i]); };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await go(AT.veronica, 'Veronica', 3); await talk(NPC.veronica, 'Veronica', [/sounds like a quest/i]); },
        find: oddenstein,
        parts: async () => { await basement(); await gauge(); await tube(); await oddenstein(); },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
