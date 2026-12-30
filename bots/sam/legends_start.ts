import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Starts Legends' Quest, which three jungle clues need: Radimus's map and a machete out of his cupboard. It ends up in the bank. The quest itself stays open.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/legends_start.ts
const JOURNAL = 7366, MAP = 714, MACHETE = 975, GUARDS = [398, 399], RADIMUS = 400, CUPBOARD = 2885, CUPBOARD_OPEN = 2886;
const AT = { seers: { x: 2726, z: 3491 }, gate: { x: 2728, z: 3347 }, radimus: { x: 2725, z: 3368 } };
const RUNES: [number, number][] = [[563, 2], [556, 10]];

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), inside = () => sdk.getState()!.player.worldZ >= 3350;
    if (!q.near(AT.radimus, 8)) {   // a run that broke off at the cupboard is still inside
        if (!q.near(AT.seers, 60)) await q.tele('camelot');
        await q.pack(AT.seers, RUNES, [MAP, MACHETE]);
    }
    if (/I can start this quest/i.test(await q.journal(JOURNAL))) {
        await q.go(AT.gate, "the Legends' Guild", 2);
        const guard = sdk.getNearbyNpcs().find(n => GUARDS.includes(n.id)); if (!guard) throw new Error('no guard at the gate');
        const a = [/what is this place/i, /can i go on the quest/i, /yes, i'd like to talk/i, /^ok,? thanks/i];
        await q.talk(guard.id, 'the guard', a); await q.listen(inside, a);
        if (!inside()) throw new Error(`not let in: ${q.last()}`);
        await q.go(AT.radimus, 'Radimus', 1); const b = [/what's involved/i, /it sounds great/i];
        await q.talk(RADIMUS, 'Radimus', b); await q.listen(() => !!q.held(MAP), b);
    }
    if (!q.held(MAP)) throw new Error(`no map: ${q.last()}`);
    if (!q.held(MACHETE)) {
        await q.go(AT.radimus, 'the cupboard', 1);
        for (let i = 0; i < 6 && !q.held(MACHETE); i++) { const c = (await sdk.scanNearbyLocs(5)).find(l => l.id === CUPBOARD || l.id === CUPBOARD_OPEN); if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, c.id === CUPBOARD ? 1 : 2); await sdk.waitForTicks(4); await q.h.chat(); }
        if (!q.held(MACHETE)) throw new Error(`no machete: ${q.last()}`);
    }
    await q.tele('camelot'); await q.go(AT.seers, 'the bank', 3); await bot.openBank(); for (const id of [MAP, MACHETE]) await bot.depositItem(q.slot(id)!, 1); await bot.closeBank();
    console.log("next: done | Legends' started, map and machete banked");
}, { timeout: 30 * 60_000 });
