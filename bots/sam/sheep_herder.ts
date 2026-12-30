import { runScript } from '../../sdk/runner';
import { isFlagged, isTileWalkable } from '../../sdk/pathfinding';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Sheep Herder, start to finish. The journal says which sheep are left, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/sheep_herder.ts
const JOURNAL = 7375;
const ITEM = { prod: 278, feed: 279, bones: 280, jacket: 284, trousers: 285, shark: 385, air: 556, law: 563, coins: 995 };   // each sheep has its own bones: 280 to 283
const NPC = { halgrive: 289, orbon: 290, sheep: 292 };   // 292 to 295
const LOC = { furnace: 165, gate: 166 };
const AT = {
    draynor: { x: 3093, z: 3243 }, halgrive: { x: 2616, z: 3300 }, orbon: { x: 2614, z: 3305 }, gate: { x: 2593, z: 3362 }, prod: { x: 2604, z: 3357 }, furnace: { x: 2604, z: 3359 },
    sheep: [{ x: 2609, z: 3345 }, { x: 2622, z: 3368 }, { x: 2562, z: 3389 }, { x: 2611, z: 3389 }],
};
const inPen = (p: Pt) => p.x >= 2595 && p.x <= 2609 && p.z >= 3351 && p.z <= 3364;
const atGate = (p: Pt) => p.x >= 2592 && p.x <= 2594 && p.z >= 3360 && p.z <= 3363;

export const DIRS = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];
const WALL = [0x20, 0x80, 0x2, 0x8];   // the wall flag on the tile being entered: south, west, north, east
/** Which ways to push a sheep, one tile a time, always from the tile behind it. Walking round it to turn costs more than a straight push. */
export function route(from: Pt, facing: number, there: (p: Pt) => boolean, open: (p: Pt, dir: number) => boolean): number[] | undefined {
    type State = { p: Pt; dir: number; via?: State };
    const queue: State[][] = [[{ p: from, dir: facing }]], seen = new Set<string>();
    for (let cost = 0; cost < queue.length; cost++) for (const s of queue[cost] ?? []) {
        const key = `${s.p.x},${s.p.z},${s.dir}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (there(s.p)) { const way: number[] = []; for (let at: State = s; at.via; at = at.via) way.unshift(at.dir); return way; }
        DIRS.forEach((d, dir) => {
            const behind = { x: s.p.x - d.x, z: s.p.z - d.z }, p = { x: s.p.x + d.x, z: s.p.z + d.z };
            if (!open(behind, dir) || !open(s.p, dir)) return;   // the first also means the bot can stand there
            (queue[cost + (dir === s.dir ? 1 : 5)] ??= []).push({ p, dir, via: s });
        });
    }
}

export type Step = 'start' | 'clothes' | 'first' | 'second' | 'third' | 'fourth' | 'finish';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/I can start this quest/i.test(text)) return 'start';
    if (/I need to get some protective clothing/i.test(text)) return 'clothes';
    if (/I should return to Councillor Halgrive/i.test(text)) return 'finish';
    const left = (['first', 'second', 'third', 'fourth'] as const).find(n => new RegExp(`(find|herded|killed) the ${n} sheep(?! and incinerated)`, 'i').test(text));
    if (!left) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return left;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, slot, held, go, use, talk } = q;
    const here = () => ({ x: me().worldX, z: me().worldZ }), same = (a: Pt, b: Pt) => a.x === b.x && a.z === b.z;
    const through = async (inside: boolean) => { if (inPen(here()) !== inside) { if (inside) await go(AT.gate, 'the gate', 1); else await go({ x: 2595, z: 3362 }, 'the gate', 1); await use(LOC.gate, 'the gate', () => inPen(here()) === inside); } };
    async function wear() {
        const worn = (id: number) => sdk.getEquipment().some(e => e.id === id);
        for (const id of [ITEM.jacket, ITEM.trousers]) if (!worn(id)) await bot.equipItem(slot(id)!);
        if (!held(ITEM.prod) && !worn(ITEM.prod)) { await through(true); await q.pickUp(ITEM.prod, AT.prod, 'the cattle prod', 1); }
        if (!worn(ITEM.prod)) await bot.equipItem(slot(ITEM.prod)!);
        for (const id of [ITEM.jacket, ITEM.trousers, ITEM.prod]) if (!worn(id)) throw new Error(`could not put on item ${id}`);
    }
    async function herd(n: number) {
        const id = NPC.sheep + n, shut = new Set<string>(), penned = () => sdk.getNearbyNpcs().some(s => s.id === id && inPen(s));
        const open = (p: Pt, dir: number) => {
            const to = { x: p.x + DIRS[dir]!.x, z: p.z + DIRS[dir]!.z };
            return !shut.has(`${p.x},${p.z},${dir}`) && isTileWalkable(0, p.x, p.z) && isTileWalkable(0, to.x, to.z) && !isFlagged(to.x, to.z, 0, WALL[dir]!) && !inPen(to) && !inPen(p) && Math.abs(to.x - 2592) < 60 && Math.abs(to.z - 3365) < 60;
        };
        if (penned()) return;
        await through(false); await go(AT.sheep[n]!, 'the sheep', 6);
        const index = sdk.getNearbyNpcs().filter(s => s.id === id).sort((a, b) => a.distance - b.distance)[0]?.index;
        const sheep = () => sdk.getNearbyNpcs().find(s => s.index === index && s.id === id && !inPen(s));
        let facing = 0, stuck = 0, lost = 0;
        for (let i = 0; i < 600 && !penned(); i++) {
            const s = sheep();
            if (!s) { await sdk.waitForTicks(2); if (penned()) break; if (!sheep()) throw new Error('lost the sheep'); continue; }
            const at = { x: s.x, z: s.z };
            if (atGate(at)) { await sdk.sendInteractNpc(s.index, 1); await sdk.waitForTicks(4); continue; }   // one more prod here sends it over the gate
            const way = route(at, facing, atGate, open);
            if (!way) {   // in a corner: left alone, it wanders off home
                if (++lost > 40) throw new Error(`no way to push the sheep from (${at.x}, ${at.z})`);
                await sdk.waitForTicks(5); continue;
            }
            lost = 0;
            if (i % 20 === 0) console.log(`sheep at (${at.x}, ${at.z}), ${way.length} to go`);
            const dir = way[0]!, d = DIRS[dir]!, behind = { x: at.x - d.x, z: at.z - d.z }, further = { x: behind.x - d.x, z: behind.z - d.z };
            const ready = () => same(here(), behind) || (dir === facing && same(here(), further));   // straight behind it, one step in is still the right side
            if (!ready()) {
                await sdk.sendWalk(behind.x, behind.z);
                await sdk.waitForCondition(() => same(here(), behind) || !sheep() || !same(sheep()!, at), 5_000).catch(() => {});
                facing = dir; continue;
            }
            facing = dir;
            await sdk.sendInteractNpc(s.index, 1);
            await sdk.waitForCondition(() => !sheep() || !same(sheep()!, at), 2_400).catch(() => {});
            stuck = sheep() && same(sheep()!, at) ? stuck + 1 : 0;
            if (stuck > 3) { shut.add(`${at.x},${at.z},${dir}`); stuck = 0; console.log(`the sheep won't go ${dir} from (${at.x}, ${at.z}): ${q.last()}`); }
        }
        if (!penned()) throw new Error('the sheep never got to the pen');
        console.log(`sheep ${n + 1} is in the pen`);
    }
    async function sheep(n: number) {
        const bones = ITEM.bones + n, lying = () => sdk.getGroundItems().some(g => g.id === bones);
        if (!held(bones)) {
            if (!held(ITEM.feed)) { await go(AT.halgrive, 'Councillor Halgrive'); await talk(NPC.halgrive, 'Councillor Halgrive'); }
            await wear(); await herd(n); await through(true);
            for (let i = 0; i < 8 && !lying(); i++) {
                const s = sdk.getNearbyNpcs().find(s => s.id === NPC.sheep + n && inPen(s));
                if (s) await sdk.sendUseItemOnNpc(slot(ITEM.feed)!.slot, s.index);
                await q.listen(lying);
            }
            const g = sdk.getGroundItems().find(g => g.id === bones);
            if (!g) throw new Error('no bones from the sheep');
            await q.pickUp(bones, { x: g.x, z: g.z }, "the sheep's bones", 1);
        }
        await wear(); await through(true);
        await go(AT.furnace, 'the incinerator'); await use(LOC.furnace, 'the incinerator', () => !held(bones), [], bones); await sdk.waitForTicks(6);
    }
    const halgrive = async () => { await go(AT.halgrive, 'Councillor Halgrive'); await talk(NPC.halgrive, 'Councillor Halgrive', [/what's wrong/i, /I can do that for you/i]); };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            for (let i = 0; i < 4 && me().level > 0; i++) await q.h.climb('down', /stair|ladder/i);   // Ernest the Chicken ends upstairs
            if (me().worldX > 2850) { await q.pack(AT.draynor, [[ITEM.coins, 1000], [ITEM.law, 1], [ITEM.air, 5], [ITEM.shark, 4]]); await q.tele('camelot'); }
            await halgrive();
        },
        clothes: async () => { await go(AT.orbon, 'Doctor Orbon'); await talk(NPC.orbon, 'Doctor Orbon', [/I'll take it/i]); },
        first: () => sheep(0), second: () => sheep(1), third: () => sheep(2), fourth: () => sheep(3),
        finish: async () => { await through(false); await halgrive(); },
    });
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
