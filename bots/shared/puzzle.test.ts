import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'fs';
import { BOARD, PANEL, PANEL_BOARD, PUZZLE } from './puzzle_client';   // first: it sets up the stand-in for the browser's DOM
import IfType from '../../server/webclient/src/config/IfType';
import ObjType from '../../server/webclient/src/config/ObjType';
import { ClientProt } from '../../server/webclient/src/io/ClientProt';
import JagFile from '../../server/webclient/src/io/JagFile';
import Packet from '../../server/webclient/src/io/Packet';
import { ServerProt } from '../../server/webclient/src/io/ServerProt';
import { captureBaseInterfaces } from '../../server/webclient/src/lite/interfaces';
import { LiteClient } from '../../server/webclient/src/lite/LiteClient';
import { dispatch } from '../../server/webclient/src/lite/protocol/incoming';
import { beside, play, solve } from './puzzle';

// bun test ./bots/shared/puzzle.test.ts   (from rs-sdk/). Needs no server: it reads the packed game files.
const ROOT = `${import.meta.dir}/../../server`, SOLVED = (first: number) => [...Array.from({ length: 24 }, (_, i) => first + i * (first === 3904 ? 2 : 1)), -1];

/** random_puzzle_slot in trail_puzzle.rs2, line for line. Its choice isn't even. */
function randomSlot(slot: number, random: (n: number) => number) {
    const left = slot % 5 !== 0 ? slot - 1 : -1, right = slot % 5 !== 4 ? slot + 1 : -1, up = slot >= 5 ? slot - 5 : -1, down = slot <= 19 ? slot + 5 : -1;
    const i = random([left, right, up, down].filter(s => s !== -1).length);
    if (left !== -1 && i === 0) return left;
    if (right !== -1 && (i === 0 && left === -1 || i === 1)) return right;
    if (up !== -1 && (i <= 1 && right === -1 || i === 2)) return up;
    return down;
}
function shuffled(first: number, seed: number) {
    const random = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };
    const b = SOLVED(first);
    for (let i = 0, at = 24; i < 101; i++) {
        const next = randomSlot(at, random);
        expect(beside(at)).toContain(next);
        [b[at], b[next]] = [b[next]!, b[at]!];
        at = next;
    }
    return b;
}

test('every shuffle the game can make is solved with legal slides', () => {
    const lengths: number[] = [];
    for (let seed = 1; seed <= 210; seed++) {
        const first = [2749, 3619, 3643, 3904][seed % 4]!, b = shuffled(first, seed), moves = solve([...b]);
        for (const slot of moves) {
            const blank = b.indexOf(-1);
            expect(beside(blank)).toContain(slot);
            [b[blank], b[slot]] = [b[slot]!, -1];
        }
        expect(b).toEqual(SOLVED(first));
        lengths.push(moves.length);
    }
    lengths.sort((a, b) => a - b);
    console.log(`moves: median ${lengths[105]}, most ${lengths.at(-1)}`);
}, 60_000);

test('a solved board needs nothing, and anything else is refused', () => {
    expect(solve(SOLVED(2749))).toEqual([]);
    expect(() => solve([])).toThrow('not a puzzle board');
    expect(() => solve(Array(25).fill(-1))).toThrow('not a puzzle board');
    expect(() => solve([2750, 2749, ...SOLVED(2749).slice(2)])).toThrow('no solution');
});

test('the ids are the server\'s own', () => {
    const pack = (f: string) => readFileSync(`${ROOT}/content/pack/${f}.pack`, 'latin1').split(/\r?\n/);
    expect(pack('interface')).toContain(`${PUZZLE}=trail_puzzle`);
    expect(pack('interface')).toContain(`${BOARD}=trail_puzzle:com_2`);
    expect(pack('interface')).toContain(`${PANEL}=reinitialisation_puzzle`);
    expect(pack('interface')).toContain(`${PANEL_BOARD}=reinitialisation_puzzle:com_3`);
    const obj = pack('obj');
    for (let i = 0; i < 24; i++) expect(obj).toContain(`${3904 + i * 2}=reinitialisation_${String(i + 1).padStart(2, '0')}`);
    for (const [set, first] of [['b', 2749], ['c', 3619], ['d', 3643]] as const) for (let i = 0; i < 24; i++) expect(obj).toContain(`${first + i}=trail_slidingpuzzle${set}${String(i + 1).padStart(2, '0')}`);
});

const FILES = `${ROOT}/engine/data/pack/client`;
test.skipIf(!existsSync(`${FILES}/interface`))('the patched client slides tiles with OPHELD5, leaves the rest alone and publishes the board', () => {
    const jag = (name: string) => new JagFile(new Uint8Array(readFileSync(`${FILES}/${name}`)));
    ObjType.init(jag('config'), true);
    IfType.init(jag('interface'), null, []);
    captureBaseInterfaces();
    const c = new LiteClient({ connection: { out: Packet.alloc(1), isClosed: false } as never, locIndex: { lookup: () => 0, mapFlags: () => 0 } as never, username: 'bota', password: 'x' });
    const give = (com: number, ids: number[]) => {   // UPDATE_INV_FULL: ids go out one higher, 0 is empty
        const p = Packet.alloc(1);
        p.p2(com); p.p2(ids.length);
        for (const id of ids) { p.p2(id + 1); p.p1(id < 0 ? 0 : 1); }
        const size = p.pos;
        p.pos = 0;
        dispatch(c, ServerProt.UPDATE_INV_FULL, p, size);
    };
    const sent = (act: () => boolean) => {
        const from = c.out.pos;
        expect(act()).toBe(true);
        const d = c.out.data.subarray(from, c.out.pos);
        expect(d.length).toBe(7);
        return [d[0], ...[1, 3, 5].map(i => d[i]! << 8 | d[i + 1]!)];
    };
    const tiles = shuffled(2749, 7), blank = tiles.indexOf(-1), slot = beside(blank)[0]!;
    give(BOARD, tiles); give(3214, [385]); give(2006, [385]);

    expect(sent(() => c.useInventoryItem(slot, 5, BOARD))).toEqual([ClientProt.OPHELD5, tiles[slot]!, slot, BOARD]);
    expect(sent(() => c.useInventoryItem(0, 5))).toEqual([ClientProt.OPHELD5, 385, 0, 3214]);
    expect(sent(() => c.useInventoryItem(0, 4, 2006))).toEqual([ClientProt.INV_BUTTON4, 385, 0, 2006]);
    const from = c.out.pos;
    expect(c.useInventoryItem(blank, 5, BOARD)).toBe(false);
    expect(c.out.pos).toBe(from);

    const puzzle = () => (c.collectBotState(1) as unknown as { puzzle: number[] | null }).puzzle;
    expect(puzzle()).toBeNull();
    c.mainModalId = PUZZLE;
    expect(puzzle()).toEqual(tiles);
});

test('a window that shuts after every move still gets solved, one that never moves does not', async () => {
    const blankAt = (b: number[]) => b.indexOf(-1), slide = (b: number[], slot: number) => { b[blankAt(b)] = b[slot]!; b[slot] = -1; };
    const run = (movesPerOpen: number) => {
        const board = Array.from({ length: 25 }, (_, i) => i === 24 ? -1 : 2749 + i * 1);   // a real picture's pieces
        for (let i = 0; i < 300; i++) { const next = beside(blankAt(board)); slide(board, next[(i * 7 + i % 3) % next.length]!); }
        let shut = true, left = 0;
        const sdk = {
            getState: () => ({ puzzle: shut ? null : board }),
            sendUseItem: async (slot: number) => { if (left-- > 0) slide(board, slot); else shut = true; },
            waitForCondition: async (ok: () => boolean) => { if (!ok()) throw new Error('timeout'); },
        };
        expect(solve(board).length).toBeGreaterThan(12);   // more moves than goes
        return play(sdk as never, 0, async () => { shut = false; left = movesPerOpen; });
    };
    await run(1);
    await expect(run(0)).rejects.toThrow('would not solve');
});
