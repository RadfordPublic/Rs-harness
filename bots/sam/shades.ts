import { runScript } from '../../sdk/runner';
import { once, questing } from '../shared/quest';
import { morytania } from '../shared/morytania';

// Shades of Mort'ton, start to finish (after Priest in Peril). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/shades.ts
const JOURNAL = 8969, SHARK = 385, NEXT_PAGE = 841;
const ID = { law: 563, air: 556, fire: 554, coins: 995, hammer: 2347, tinder: 590, logs: 1511, yew: 1515, ashes: 592, herb: 203, tarromin: 253, vial: 227, mix: 95, plank: 960, brick: 3420, paste: 1941, book: 3395, remains: 3396, oil: 3424, pyreLogs: 3438 };
const SERUM = [3414, 3412, 3410, 3408], SACRED = [3432, 3434];   // the emptiest vial first
const NPC = { razmire: [1254, 1253], ulsquire: [1252, 1251], shade: [1240, 1241] };
const LOC = { swampGate: 3506, shelf: 4062, coldAltar: 4091, altar: 4090, pyre: 4093, pyreLogs: 4094, pyreRemains: 4100 };
/** A wall's look runs from bare (4068, corners 4079) to finished ten steps on. */
export const wallLevel = (id: number) => id >= 4068 && id <= 4078 ? id - 4068 : id >= 4079 && id <= 4089 ? id - 4079 : undefined;
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    gate: [0, 3425, 3485, 3444, 3459], town: [0, 3444, 3457, 3481, 3280], shelf: [0, 3481, 3280, 3482, 3280], razmire: [0, 3481, 3280, 3489, 3295], ulsquire: [0, 3481, 3280, 3496, 3290], shades: [0, 3481, 3280, 3488, 3283], temple: [0, 3481, 3280, 3506, 3313], pyre: [0, 3481, 3280, 3464, 3284],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'diary' | 'serum' | 'ask' | 'kill' | 'remains' | 'show' | 'temple' | 'build' | 'oil' | 'logs' | 'burn' | 'tell';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/spirit was released, I should tell/i, 'tell'], [/need to put the ?shade remains on|Maybe the pyre logs are|I have some Shade remains|I have some pyre logs/i, 'burn'], [/holy cremation/i, 'logs'], [/make use of the altar/i, 'oil'],
        [/I've started rebuilding|wishes he could rebuild it/i, 'build'], [/investigate around here/i, 'temple'], [/should show the shade remains/i, 'show'], [/should return to Razmire/i, 'remains'], [/asked me to kill five shades/i, 'kill'],
        [/ask a few questions about|wonder what the serum is used for/i, 'ask'], [/discovered a diary|found a diary/i, 'serum'], [/I can start this quest/i, 'diary']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), mory = morytania(bot, sdk), { me, held, slot } = q;
    const SEERS = { x: 2726, z: 3491 }, TEMPLE = { x: 3405, z: 3507 };
    const go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const south = () => me().worldZ < 3458 && me().worldZ > 3200 && me().worldX > 3392;
    const serum = () => SERUM.map(slot).find(s => s), doses = () => SERUM.reduce((a, id, i) => a + count(id) * (i + 1), 0);
    const locs = (id: number, d = 12) => sdk.scanNearbyLocs(d).then(all => all.filter(l => l.id === id).sort((a, b) => a.distance - b.distance));

    async function kit() {
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        // Ashes come from fires, three of them, lit outside the bank.
        await q.pack(SEERS, [[ID.tinder, 1], [ID.herb, 3], [ID.vial, 3]], [ID.ashes, ID.ashes, ID.ashes, ID.tarromin]);
        while (held(ID.herb)) { const n = count(ID.herb); await sdk.sendUseItem(slot(ID.herb)!.slot, 1); await sdk.waitForCondition(() => count(ID.herb) < n, 5_000); }
        for (let i = 0; i < 9 && count(ID.mix) < 3; i++) { const n = count(ID.mix); await sdk.sendUseItemOnItem(slot(ID.tarromin)!.slot, slot(ID.vial)!.slot); await sdk.waitForCondition(() => count(ID.mix) > n, 5_000).catch(() => {}); }
        const need = 3 - count(ID.ashes);
        if (need > 0) {
            if (!(await bot.openBank()).success) throw new Error("the bank won't open"); await q.take(ID.yew, need); await bot.closeBank();
            const at = { x: 2726, z: 3485 }; await q.go(at, 'a spot for fires', 1);
            while (held(ID.yew)) { const n = count(ID.yew); await bot.burnLogs(/^yew logs$/i); if (count(ID.yew) === n) await bot.walkTo(at.x + 2, at.z - 2, 0); }
            for (let i = 0; i < 60 && count(ID.ashes) < 3; i++) { const g = sdk.getGroundItems().find(g => g.id === ID.ashes); if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8); }
            if (count(ID.ashes) < 3) throw new Error(`only ${count(ID.ashes)} ashes`);
        }
        const mixes = count(ID.mix);
        if (mixes < 3) throw new Error(`only ${mixes} tarromin mixes: ${q.last()}`);
        if (!(await bot.openBank()).success) throw new Error("the bank won't open");
        const loose = [ID.vial, ID.tarromin]; for (const id of loose) if (held(id)) await bot.depositItem(slot(id)!, -1);
        for (const [id, n] of [[ID.law, 4], [ID.air, 20], [ID.fire, 4], [ID.coins, 20000], [ID.hammer, 1], [ID.logs, 1], [SHARK, 8]]) await q.take(id, n);
        for (const id of [...SERUM, ...SACRED, ID.book, ID.oil, ID.pyreLogs]) await q.take(id, 1, false);
        await q.take(ID.remains, 5, false); await bot.closeBank();
    }
    async function toTown(fresh = false) {
        if (south() && !fresh) return;
        if (!south()) {
            if (!mory.below() && !mory.there()) { if (!held(ID.tinder) || !held(ID.law) || !(count(ID.mix) || doses())) await kit(); if (!q.near(TEMPLE, 120)) await q.tele('varrock'); }
            await mory.cross(true); await go('gate'); await q.use(LOC.swampGate, 'the swamp gate', south, [/yes|enter/i]);
        }
        await go('town', 3);
    }
    async function brew() { for (let i = 0; i < 6 && count(ID.mix); i++) { const n = count(ID.mix); await sdk.sendUseItemOnItem(slot(ID.ashes)!.slot, slot(ID.mix)!.slot); await sdk.waitForCondition(() => count(ID.mix) < n, 5_000).catch(() => {}); } }
    /** A dose of serum, and the talk that follows it. */
    async function dose(who: 'razmire' | 'ulsquire', answers: RegExp[]) {
        await toTown(); await brew();
        if (!serum()) { await q.tele('varrock'); await kit(); await toTown(); await brew(); }
        await go(who, 4);
        for (let i = 0; i < 4; i++) {
            const n = sdk.getNearbyNpcs().filter(n => NPC[who].includes(n.id)).sort((a, b) => a.distance - b.distance)[0], s = serum();
            if (!n || !s) throw new Error(`no ${n ? 'serum left' : who}`);
            await q.useOn(s.slot, n);
            if (!await sdk.waitForCondition(st => st.dialog.isOpen, 10_000).then(() => true, () => false)) continue;
            console.log(`${who}: ${(await q.h.chat(answers)).slice(-250)}`);
            return;
        }
        throw new Error(`${who} takes no serum: ${q.last()}`);
    }
    async function fightShade(won: () => boolean) {
        for (let i = 0; i < 80 && !won(); i++) {
            await q.eat();
            const n = sdk.getNearbyNpcs().filter(n => NPC.shade.includes(n.id) && n.hp !== 0 && n.reachable !== false).sort((a, b) => b.id - a.id || a.distance - b.distance)[0];
            if (n && !me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => won() || me().hp < 55, 3_000).catch(() => {});
        }
    }
    async function gather(n: number) {
        await toTown(); if (count(ID.remains) < n) await go('shades', 3);
        const drop = () => sdk.getGroundItems().filter(g => g.id === ID.remains).sort((a, b) => a.distance - b.distance)[0];
        for (let i = 0; i < 25 && count(ID.remains) < n; i++) { const g = drop(); if (g) await bot.pickupItem(g); else await fightShade(() => !!drop()); }
        if (count(ID.remains) < n) throw new Error(`only ${count(ID.remains)} shade remains`);
    }
    async function materials() {
        await dose('razmire', [/building store/i, /running out of building/i]);
        await sdk.waitForCondition(() => sdk.getState()!.shop.isOpen, 5_000);
        const sets = Math.min(9, Math.floor((27 - sdk.getInventory().length) / 2));
        for (const [item, n] of [[/^swamp paste$/i, sets * 5], [/plank/i, sets], [/limestone brick/i, sets]] as [RegExp, number][]) await bot.buyFromShop(item, n);
        await bot.closeShop(); console.log(`materials: ${count(ID.plank)} planks, ${count(ID.brick)} bricks, ${count(ID.paste)} paste`);
        if (!held(ID.plank) || !held(ID.brick) || !held(ID.paste)) throw new Error(`no materials: ${q.last()}`);
    }
    /** Repairs the lowest wall over and over until it is `done`. */
    async function repair(done: () => Promise<boolean>) {
        await toTown();
        for (let i = 0, log = -1; i < 700; i++) {
            if (await done()) return;
            await q.eat(); await go('temple', 6);
            const walls = (await sdk.scanNearbyLocs(14)).filter(l => wallLevel(l.id) !== undefined).sort((a, b) => wallLevel(a.id)! - wallLevel(b.id)! || a.distance - b.distance);
            const total = walls.reduce((a, l) => a + wallLevel(l.id)!, 0);
            if (Math.floor(total / 15) !== log) { log = Math.floor(total / 15); console.log(`temple: ${total}/150 over ${walls.length} walls, hp ${me().hp}`); }
            const w = walls[0]; if (!w) { await sdk.waitForTicks(3); continue; }
            await sdk.sendInteractLoc(w.x, w.z, w.id, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen || me().hp < 55, 6_000).catch(() => {});
            if (/material resource/i.test(await q.h.chat())) await materials();
        }
        throw new Error('the temple never got finished');
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        diary: async () => {
            await toTown(); await go('shelf', 2);
            if (!held(ID.book)) await q.use(LOC.shelf, 'the diary', () => held(ID.book));
            await sdk.sendUseItem(slot(ID.book)!.slot, 1); await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {}); await q.h.chat(); await sdk.waitForTicks(2);
            for (let i = 0; i < 13; i++) { await sdk.sendClickComponent(NEXT_PAGE); await sdk.waitForTicks(2); }
        },
        serum: async () => { await toTown(); await brew(); if (!serum()) await kit(); },
        ask: () => dose('razmire', [/worth doing around here/i, /dispatch those dark/i]),
        kill: () => gather(Math.max(5, count(ID.remains) + 1)),
        remains: async () => { await gather(5); await dose('razmire', [/ok, thanks/i]); },
        show: async () => { await gather(1); await dose('ulsquire', []); },
        temple: () => dose('ulsquire', [once(/tell me about that temple/i), /ok,? thanks/i]),
        build: async () => { if (!held(ID.plank)) await materials(); await repair(async () => sdk.getState()!.gameMessages.some(m => /allowed to light the holy fire/i.test(m.text))); },
        oil: async () => {
            await toTown();
            if (!held(ID.oil)) await dose('ulsquire', [once(/when the temple is built/i), /ok,? thanks/i]);
            await go('temple', 4);
            const lit = async () => (await locs(LOC.altar)).length > 0, ready = async () => await lit() || (await locs(LOC.coldAltar)).length > 0;
            for (let i = 0; i < 25 && held(ID.oil); i++) {
                await repair(ready);
                const id = await lit() ? LOC.altar : LOC.coldAltar, l = (await locs(id))[0], oil = slot(ID.oil);
                if (!l || !oil) continue;
                await (id === LOC.altar ? sdk.sendUseItemOnLoc(oil.slot, l.x, l.z, id) : sdk.sendInteractLoc(l.x, l.z, id, 1));
                await sdk.waitForCondition(s => !held(ID.oil) || s.dialog.isOpen, 6_000).catch(() => {});
                if (/sanctity/i.test(await q.h.chat())) { const until = Date.now() + 60_000; await repair(async () => Date.now() > until); }
            }
            if (held(ID.oil)) throw new Error(`the oil is not sacred: ${q.last()}`);
        },
        logs: async () => {
            const oil = SACRED.map(slot).find(s => s); if (!oil || !held(ID.logs)) throw new Error('no sacred oil or no logs');
            await sdk.sendUseItemOnItem(oil.slot, slot(ID.logs)!.slot); await sdk.waitForCondition(() => held(ID.pyreLogs), 6_000);
        },
        burn: async () => {
            await gather(1); if (!held(ID.pyreLogs)) throw new Error('no pyre logs');
            await go('pyre', 2);
            await q.use(LOC.pyre, 'logs on the pyre', () => !held(ID.pyreLogs), [], ID.pyreLogs);
            const n = count(ID.remains); await q.use(LOC.pyreLogs, 'the remains on the pyre', () => count(ID.remains) < n, [], ID.remains);
            for (let i = 0; i < 6; i++) { const l = (await locs(LOC.pyreRemains))[0]; if (!l) break; await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForTicks(8); }
        },
        tell: () => dose('ulsquire', []),
    });
}, { timeout: 120 * 60_000 });
