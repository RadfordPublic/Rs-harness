import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Sea Slug, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/sea_slug.ts
// Needs firemaking 30, and logs and a tinderbox in the bank.
const JOURNAL = 7374;
const ITEM = { shark: 385, water: 555, air: 556, law: 563, tinderbox: 590, lit: 594, torch: 596, coins: 995, dampSticks: 1467, drySticks: 1468, glass: 1469, logs: 1511, flour: 1933, tar: 1939, rawPaste: 1940, paste: 1941 };
const NPC = { bailey: 695, caroline: 696, sunkBoat: 698, platformBoat: 699, shoreBoat: 700, kent: 701 };
const LOC = { ladder: 2517, panel: 2518, crates: 2519, crane: 2520, ladderTop: 1746 };
const AT = {
    seers: { x: 2724, z: 3493 }, wydin: { x: 3014, z: 3205 }, tar: { x: 3171, z: 3177 }, fire: { x: 3087, z: 3250 }, caroline: { x: 2716, z: 3303 }, shoreBoat: { x: 2720, z: 3305 }, ladder: { x: 2783, z: 3285 }, platformBoat: { x: 2782, z: 3275 },
    crates: { x: 2764, z: 3286 }, panel: { x: 2766, z: 3288 }, crane: { x: 2768, z: 3290 }, kent: { x: 2794, z: 3321 }, sunkBoat: { x: 2798, z: 3320 }, bailey: { x: 2763, z: 3277 }, glass: { x: 2765, z: 3278 }, sticks: { x: 2784, z: 3289 },
};

export type Step = 'start' | 'holgart' | 'paste' | 'kennith' | 'kent' | 'torch' | 'escape' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/take the boat back to shore/i, 'finish'], [/won't go near the Sea Slugs/i, 'escape'], [/lighting this damp torch/i, 'torch'], [/need to find Kent\./i, 'kent'], [/need to find Kent and Kennith/i, 'kennith'],
        [/bring him some Swamp Paste|take the Swamp Paste to Holgart/i, 'paste'], [/need to talk to Holgart/i, 'holgart'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, slot, held, go, use, talk, tele } = q;
    const island = () => me().worldZ > 3310 && me().worldX > 2785, platform = () => !island() && me().worldX > 2755 && me().worldX < 2800 && me().worldZ > 3265 && me().worldZ < 3300;
    /** Swamp paste: tar and flour, warmed over a fire. */
    async function makePaste() {
        if (held(ITEM.paste)) return;
        if (!held(ITEM.rawPaste)) {
            if (!held(ITEM.logs) || !held(ITEM.tinderbox) || !held(ITEM.law)) {
                if (!near(AT.seers, 40)) await tele('camelot');
                await q.pack(AT.seers, [[ITEM.coins, 200], [ITEM.law, 3], [ITEM.air, 20], [ITEM.water, 2], [ITEM.tinderbox, 1], [ITEM.logs, 2], [ITEM.shark, 6]], [ITEM.paste]);
                if (held(ITEM.paste)) return;
                await tele('falador');
            }
            await q.buy(ITEM.flour, 1, AT.wydin, /wydin/i, /^pot of flour$/i);
            await q.pickUp(ITEM.tar, AT.tar, 'swamp tar', 1); await q.mix(ITEM.flour, ITEM.tar, ITEM.rawPaste);
        }
        await go(AT.fire, 'open ground', 1);   // the swamp will not take a fire
        const fire = async () => (await sdk.scanNearbyLocs(4)).find(l => /^fire$/i.test(l.name));
        for (let i = 0; i < 3 && !held(ITEM.paste); i++) {
            if (!await fire()) await bot.burnLogs(slot(ITEM.logs)!);
            const f = await fire();
            if (f) { await sdk.sendUseItemOnLoc(slot(ITEM.rawPaste)!.slot, f.x, f.z, f.id); await q.listen(() => held(ITEM.paste)); }
        }
        if (!held(ITEM.paste)) throw new Error(`no swamp paste: ${q.last()}`);
    }
    const floor = async (n: 0 | 1) => {
        if (me().level === n) return;
        await go(AT.ladder, 'the platform ladder', 1);
        // The platform stands over water, where the client lists no locs. The server still takes the click.
        for (let i = 0; i < 6 && me().level !== n; i++) { await sdk.sendInteractLoc(2784, 3286, n ? LOC.ladder : LOC.ladderTop, 1); await sdk.waitForTicks(5); }
        if (me().level !== n) throw new Error(`stuck at the platform ladder ${h.pos()}: ${q.last()}`);
    };
    /** Holgart's boat, wherever it is. It waits a moment, then lands him. */
    async function row(there: () => boolean, answers: RegExp[]) {
        if (there()) return;
        if (platform()) await floor(0); else if (!island() && !near(AT.caroline, 60)) await tele('camelot');
        const [spot, id] = platform() ? [AT.platformBoat, NPC.platformBoat] : island() ? [AT.sunkBoat, NPC.sunkBoat] : [AT.shoreBoat, NPC.shoreBoat];
        await go(spot, 'Holgart'); await talk(id, 'Holgart', answers); await q.listen(there, answers);
        await sdk.waitForCondition(there, 8_000).catch(() => {}); await h.chat();
        if (!there()) throw new Error(`stuck: Holgart left him at ${h.pos()}: ${q.last()}`);
    }
    const toPlatform = () => row(platform, [/let'?s do it/i, /Will you take me there/i]);
    /** One plain click: walkTo trips over the doors up here, which the client does not list. */
    const step = async (x: number, z: number) => { await sdk.sendWalk(x, z); await sdk.waitForCondition(s => s.player.worldX === x && s.player.worldZ === z, 6_000).catch(() => {}); };
    const shout = async () => {
        if (!near({ x: 2764, z: 3286 }, 0)) {
            if (!near({ x: 2766, z: 3286 }, 6)) await go({ x: 2768, z: 3283 }, 'the crates', 2);
            await step(2765, 3285); console.log(`outside the closet: ${h.pos()}`);
            for (let i = 0; i < 4 && !near({ x: 2764, z: 3286 }, 0); i++) { await sdk.sendInteractLoc(2764, 3285, 1530, 1); await sdk.waitForTicks(3); await step(2764, 3286); console.log(`in the closet? ${h.pos()}: ${q.last()}`); }
        }
        await sdk.sendInteractLoc(2764, 3287, LOC.crates, 1); await sdk.waitForTicks(3); await q.listen(() => false);
    };
    const once = async (id: number, x: { x: number; z: number }, loc: { x: number; z: number }, what: string, ticks: number) => {
        await go(x, what, 1); await sdk.sendInteractLoc(loc.x, loc.z, id, 1); await sdk.waitForTicks(ticks); console.log(`${what}: ${q.last()}`);
    };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await makePaste(); if (!near(AT.caroline, 60)) await tele('camelot'); await go(AT.caroline, 'Caroline'); await talk(NPC.caroline, 'Caroline', [/how do I get there/i]); },
        holgart: async () => { await go(AT.shoreBoat, 'Holgart'); await talk(NPC.shoreBoat, 'Holgart'); },
        paste: async () => { await makePaste(); if (!near(AT.caroline, 60)) await tele('camelot'); await toPlatform(); },
        kennith: async () => { await toPlatform(); await floor(1); await shout(); },
        kent: async () => {
            if (!island()) await row(() => island() || (platform() && me().level === 0), [/let'?s do it/i, /Will you take me there/i]);
            if (!island()) await row(island, []);
            await go(AT.kent, 'Kent'); await talk(NPC.kent, 'Kent'); await q.listen(() => false);
        },
        torch: async () => {
            await toPlatform(); await floor(0);
            if (!held(ITEM.torch)) { await go(AT.bailey, 'Bailey'); await talk(NPC.bailey, 'Bailey'); }
            if (!held(ITEM.drySticks)) {
                await q.pickUp(ITEM.glass, AT.glass, 'broken glass', 1); await q.pickUp(ITEM.dampSticks, AT.sticks, 'damp sticks', 1);
                await q.mix(ITEM.glass, ITEM.dampSticks, ITEM.drySticks);
            }
            for (let i = 0; i < 30 && !held(ITEM.lit); i++) { await sdk.sendUseItem(slot(ITEM.drySticks)!.slot); await sdk.waitForTicks(3); }
            if (!held(ITEM.lit)) throw new Error(`the torch won't light: ${q.last()}`);
        },
        escape: async () => {   // the journal says the same for all four, and doing one twice does nothing
            if (!platform()) throw new Error(`the boat puts the torch out; he is at ${h.pos()}`);
            await floor(1); await shout(); await once(LOC.panel, AT.panel, { x: 2765, z: 3288 }, 'the loose panel', 6); await shout(); await once(LOC.crane, AT.crane, { x: 2768, z: 3286 }, 'the crane', 10);
        },
        finish: async () => { await row(() => !platform() && !island(), []); await go(AT.caroline, 'Caroline'); await talk(NPC.caroline, 'Caroline'); },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
