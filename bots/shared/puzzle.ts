import type { BotSDK } from '../../sdk';

// Solver for the sliding puzzle box of hard clues: 5x5, slot = row * 5 + column, the blank ends up bottom right (slot 24).
// The rules are in server/content/scripts/minigames/game_trail/scripts/trail_puzzle.rs2.

const SETS = [[2749, 1], [3619, 1], [3643, 1], [3904, 2]] as const;   // first tile and step of each picture of 24; the last is the control panel of Monkey Madness
const BLANK = 24;
/** Placed one group at a time; tiles already placed never move again. The rest of the board is the last group. */
const GROUPS = [[0, 1], [2, 3, 4], [5, 6], [7, 8, 9], [10, 15, 20], [11, 16, 21], [12, 13, 14, 17, 18, 19, 22, 23]];

export const beside = (slot: number) => [slot % 5 > 0 ? slot - 1 : -1, slot % 5 < 4 ? slot + 1 : -1, slot - 5, slot + 5].filter(s => s >= 0 && s < 25);

/** `board`: 25 item ids, -1 for the blank. Returns the slots to click, in order: each holds the tile that slides into the blank. */
export function solve(board: number[]): number[] {
    const set = SETS.find(([f, by]) => board.every(id => id === -1 || id >= f && id < f + BLANK * by && (id - f) % by === 0));
    if (!set || board.length !== 25 || new Set(board).size !== 25) throw new Error(`not a puzzle board: ${board}`);
    const cells = board.map(id => id === -1 ? BLANK : (id - set[0]) / set[1]), locked = new Set<number>(), moves: number[] = [];
    for (const group of GROUPS) {
        for (const slot of place(group, cells, locked)) {
            const blank = cells.indexOf(BLANK);
            cells[blank] = cells[slot]!; cells[slot] = BLANK;
            moves.push(slot);
        }
        for (const s of group) locked.add(s);
    }
    return moves;
}

/** Breadth-first over where the blank and the group's tiles are; the other tiles don't matter. */
function place(group: number[], cells: number[], locked: Set<number>): number[] {
    type Node = { at: number[]; from: Node | null };   // at[0] is the blank
    const key = (at: number[]) => at.reduce((k, s) => k * 25 + s, 0);
    const queue: Node[] = [{ at: [BLANK, ...group].map(t => cells.indexOf(t)), from: null }], seen = new Set([key(queue[0]!.at)]);
    for (const node of queue) {
        if (group.every((s, i) => node.at[i + 1] === s)) {
            const path: number[] = [];
            for (let n = node; n.from; n = n.from) path.unshift(n.at[0]!);
            return path;
        }
        const blank = node.at[0]!;
        for (const slot of beside(blank)) {
            if (locked.has(slot)) continue;
            const at = node.at.map(s => s === slot ? blank : s), k = (at[0] = slot, key(at));
            if (!seen.has(k)) { seen.add(k); queue.push({ at, from: node }); }
        }
    }
    throw new Error('this board has no solution');
}

/** Undefined without shared/puzzle_client.ts as the game client, null while no puzzle is open. */
export const puzzleBoard = (sdk: BotSDK) => (sdk.getState() as unknown as { puzzle?: number[] | null }).puzzle;
/** Slides the puzzle that `open` brings up into place. No bot.* calls while it's open: they shut the window. `done` is for a puzzle that shuts itself on the last piece and leaves the old board showing. The board stays as it was, unless he logs out. */
export async function play(sdk: BotSDK, component: number, open: () => Promise<unknown>, done = () => false) {
    const board = () => puzzleBoard(sdk), ready = () => new Set(board()).size === 25, t0 = Date.now();
    for (let i = 0, sent = 0, best = Infinity; i < 12; i++) {   // twelve goes without getting closer: a blow shuts the window, often after a single move
        if (done()) { console.log(`puzzle solved: ${sent} moves in ${Math.round((Date.now() - t0) / 1000)}s`); return; }
        if (!ready()) { await open(); await sdk.waitForCondition(ready, 5_000).catch(() => {}); continue; }
        const moves = solve(board()!);
        if (!moves.length) { console.log(`puzzle solved: ${sent} moves in ${Math.round((Date.now() - t0) / 1000)}s`); return; }
        console.log(`puzzle: ${moves.length} moves to go`);
        if (moves.length < best) { best = moves.length; i = 0; }
        for (const slot of moves) {
            await sdk.sendUseItem(slot, 5, component); sent++;
            if (!await sdk.waitForCondition(() => board()?.[slot] === -1, 2_000).then(() => true, () => false)) break;   // look again and solve from there
        }
    }
    throw new Error('the puzzle would not solve');
}
