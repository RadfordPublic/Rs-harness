// Shared helpers for test1's quest and skilling scripts.
import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import { findLongPath } from '../../sdk/pathfinding';

export type Pt = { x: number; z: number };
/** Past Shantay's gate (3302, 3116), with the strip outside Al Kharid's south-west wall. The zones are in desert_heat_zones.dbrow. */
export const inDesert = (p: Pt) => p.x >= 3136 && p.x < 3392 && p.z >= 2944 && p.z < (p.x < 3295 ? 3136 : p.x > 3304 && p.x < 3310 ? 3118 : 3117);

/** The point at most `most` tiles from `a` on the straight line to `b`. */
export function shorten(a: Pt, b: Pt, most: number): Pt {
    const k = Math.min(1, most / Math.max(1, Math.abs(b.x - a.x), Math.abs(b.z - a.z)));
    return { x: a.x + Math.round((b.x - a.x) * k), z: a.z + Math.round((b.z - a.z) * k) };
}

export function helpers(bot: BotActions, sdk: BotSDK) {
    const pos = () => { const p = sdk.getState()!.player; return `(${p.worldX}, ${p.worldZ}, L${p.level})`; };
    const count = (re: RegExp) => sdk.getInventory().filter(i => re.test(i.name)).reduce((n, i) => n + i.count, 0);
    const has = (re: RegExp) => count(re) > 0;
    const freeSlots = () => 28 - sdk.getInventory().length;
    const messages = () => sdk.getState()!.gameMessages.map(m => m.text);

    // Al Kharid sits behind the toll gate (3268, 3227/3228). The pathfinder won't pay the 10gp,
    // so any walk that crosses it goes to the gate, opens it and says yes first.
    const inKharid = (p: Pt) => p.x >= 3268 && p.x < 3400 && p.z >= 3110 && p.z <= 3330 && !inDesert(p);
    async function crossGate() {
        const me = () => sdk.getState()!.player;
        const inside = inKharid({ x: me().worldX, z: me().worldZ });
        // Several tries: while another bot walks through, the gate is gone or the guard is busy.
        for (let tries = 0; tries < 5 && (me().worldX >= 3268) === inside; tries++) {
            for (let i = 0; i < 6 && !(await bot.walkTo(inside ? 3269 : 3266, 3228, 1)).success; i++);
            const gate = (await sdk.scanNearbyLocs(5)).find(l => /gate/i.test(l.name) && l.x === 3268);
            if (!gate) { await sdk.waitForTicks(3); continue; }
            await bot.interactLoc(gate, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {});
            await chat([/^yes, ok/i]);
            await sdk.waitForCondition(s => (s.player.worldX >= 3268) !== inside, 10_000).catch(() => {});
        }
        if ((me().worldX >= 3268) === inside) throw new Error(`toll gate: still ${inside ? 'in' : 'outside'} Al Kharid (coins ${count(/^coins$/i)})`);
        if (inside) await bot.walkTo(3264, 3228, 0);   // right at the gate, the pathfinder's way to Varrock leads back through it
        console.log(`through the toll gate: ${pos()}`);
    }

    async function walk(t: Pt, label: string, tolerance = 3) {
        const p = sdk.getState()!.player;
        if (p.level === 0 && inKharid({ x: p.worldX, z: p.worldZ }) !== inKharid(t)) await crossGate();
        let r = await bot.walkTo(t.x, t.z, tolerance);
        for (let i = 0; i < 6 && !r.success; i++) {
            // The client turns down a click too far off; walkTo then wanders to the nearest door and repeats it. Shorter steps, with the bends each costing one, get him past that stretch.
            let moved = false;
            for (let n = 0; n < 10; n++) {
                const { worldX: x, worldZ: z, level } = sdk.getState()!.player, next = findLongPath(level, x, z, t.x, t.z, 3000)[0];
                if (!next) break;
                const at = shorten({ x, z }, next, 12);
                await sdk.sendWalk(at.x, at.z);
                await sdk.waitForCondition(s => s.player.worldX === at.x && s.player.worldZ === at.z, 6_000).catch(() => {});
                const p = sdk.getState()!.player;
                if (p.worldX === x && p.worldZ === z) break;
                moved = true;
                if (Math.max(Math.abs(p.worldX - t.x), Math.abs(p.worldZ - t.z)) <= tolerance) break;
            }
            if (!moved) break;
            r = await bot.walkTo(t.x, t.z, tolerance);
        }
        console.log(`walk ${label}: ${r.success ? 'ok' : r.message} now ${pos()}`);
        return r.success;
    }

    // Click through a dialog, picking the first option matching any of `prefer`. Returns everything that was said.
    async function chat(prefer: RegExp[] = []) {
        let closedFor = 0, said = '';
        for (let i = 0; i < 80; i++) {
            const d = sdk.getState()?.dialog;
            // Pages can be a tick or two apart (mesbox, inv changes), so only stop after a quiet spell.
            if (!d?.isOpen) { if (++closedFor >= 4) return said; await sdk.waitForTicks(1); continue; }
            closedFor = 0;
            if (d.isWaiting) { await sdk.waitForTicks(1); continue; }
            said += ` ${d.text || (d.allComponents ?? []).map(c => c.text).join(' ')}`;   // the headless client leaves `text` empty
            const pick = d.options.length > 1 && prefer.length
                ? d.options.find(o => prefer.some(p => p.test(o.text)))
                : undefined;
            if (pick) console.log(`  * ${pick.text}`);
            else if (d.options.length > 1) console.log(`  ? options: ${d.options.map(o => o.text).join(' | ')}`);
            await sdk.sendClickDialog(pick ? pick.index : d.options[0]?.index ?? 0);
            await sdk.waitForTicks(1);
        }
        return said;
    }

    async function talk(npc: RegExp, prefer: RegExp[] = []) {
        let r = await bot.talkTo(npc);
        const n = r.success ? null : sdk.findNearbyNpc(npc);
        if (n && !n.reachable) {   // a shut door between them: walk right up to them, which opens it
            await walk({ x: n.x, z: n.z }, `up to ${n.name}`, 1);
            r = await bot.talkTo(npc);
        }
        console.log(`talk ${npc}: ${r.success ? 'ok' : r.message}`);
        // talkTo can give up just before a slow dialog opens, so give it a few more ticks.
        const opened = r.success || await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).then(() => true, () => false);
        if (opened) await chat(prefer);
        return opened;
    }

    async function climb(dir: 'up' | 'down', name = /ladder|staircase/i) {
        const opt = dir === 'up' ? /(climb|walk)[- ]up/i : /(climb|walk)[- ]down/i;
        const locs = await sdk.scanNearbyLocs(15);
        // Nearest reachable one first; a closer staircase behind a wall is a common trap.
        const stairs = locs.filter(l => name.test(l.name) && l.optionsWithIndex.some(o => opt.test(o.text)))
            .sort((a, b) => Number(b.reachable !== false) - Number(a.reachable !== false) || a.distance - b.distance)[0];
        if (!stairs) { console.log(`nothing to climb ${dir}`); return false; }
        const before = sdk.getState()!.player;
        await bot.interactLoc(stairs, opt);
        // Basements are a z offset of ~6400 on the same level, so watch both.
        await sdk.waitForCondition(s => s.player.level !== before.level || Math.abs(s.player.worldZ - before.worldZ) > 1000, 10_000).catch(() => {});
        await sdk.waitForTicks(2);   // uses sent straight after a plane change can be dropped
        console.log(`climb ${dir} ${stairs.name}: ${pos()}`);
        return true;
    }

    async function scan(label: string, radius = 12) {
        const locs = await sdk.scanNearbyLocs(radius);
        const names = [...new Set(locs.filter(l => l.optionsWithIndex.length).map(l => `${l.name}@${l.x},${l.z}`))];
        console.log(`${label} ${pos()} locs:`, names.slice(0, 30).join('  '));
        console.log('npcs:', sdk.getNearbyNpcs().map(n => `${n.name}@${n.x},${n.z}`).slice(0, 20).join(', '));
    }

    // Cross the Al Kharid toll gate (x 3268, z 3227-3228; x >= 3268 is the Al Kharid side) towards
    // `side`, paying the border guard 10gp from the inventory. The walk to the gate can already
    // land on the far side, so check before paying.
    async function tollGate(side: 'east' | 'west') {
        const there = () => (sdk.getState()!.player.worldX >= 3268) === (side === 'east');
        if (there()) return true;
        await walk({ x: side === 'east' ? 3267 : 3268, z: 3227 }, 'toll gate', 1);
        if (there()) return true;
        if (count(/^coins$/i) < 10) { console.log('toll gate: need 10gp in the inventory'); return false; }
        const gate = (await sdk.scanNearbyLocs(5)).find(l => /^gate$/i.test(l.name));
        if (!gate) { await scan('no toll gate', 5); return false; }
        await bot.interactLoc(gate, /open/i);
        await chat([/^yes, ok/i]);
        await sdk.waitForCondition(() => there(), 10_000).catch(() => {});
        console.log(`toll gate: now ${pos()}`);
        return there();
    }

    // The dusty key gate in Taverley Dungeon (2924, 9803) is a wall on the west edge of its tile: outside is x >= 2924,
    // the dragons' and hellhounds' side x <= 2923. The pathfinder treats it as an ordinary door, so walks never cross it.
    async function dustyGate(goIn: boolean) {
        const me = () => sdk.getState()!.player;
        const from = goIn ? 2924 : 2923;
        for (let i = 0; i < 3 && !(me().worldX === from && me().worldZ === 9803); i++) await bot.walkTo(from, 9803, 0);
        const gate = (await sdk.scanNearbyLocs(4)).find(l => l.x === 2924 && l.z === 9803);
        if (!gate) { await scan('no gate'); return false; }
        if (goIn) await bot.useItemOnLoc(/^dusty key$/i, gate);
        else await bot.interactLoc(gate, 1);
        await sdk.waitForCondition(() => (me().worldX < 2924) === goIn, 8_000).catch(() => {});
        console.log(`gate ${goIn ? 'in' : 'out'}: ${pos()} | ${messages().slice(-1).join('')}`);
        return (me().worldX < 2924) === goIn;
    }

    return { pos, count, has, freeSlots, messages, walk, chat, talk, climb, scan, tollGate, dustyGate };
}
