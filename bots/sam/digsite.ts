import { runScript } from '../../sdk/runner';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// The Digsite Quest, start to finish. Each step comes from the journal, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/digsite.ts
const JOURNAL = 7354;
const NPC = { workman: 613, caveman: 614, green: 615, orange: 616, purple: 617, examiner: 618, expert: 619, guide: 620, curator: 646 };
const ITEM = {
    vial: 229, pestle: 233, tinderbox: 590, jar: 669, brush: 670, greenRock: 671, orangeRock: 672, purpleRock: 673, trowel: 676, tray: 677, mud: 679, talisman: 681, letter: 682, stamped: 683, scroll: 696, tablet: 699,
    powder: 700, nitrate: 701, liquid: 702, nitro: 703, ground: 704, mix1: 705, mix2: 706, compound: 707, root: 708, chestKey: 709, rope: 954, charcoal: 973, opal: 1609, rawOpal: 1625, chisel: 1755, tea: 1978, coins: 995, law: 563, air: 556, fire: 554, shark: 385,
};
const LOC = { winch: 2350, privateWinch: 2351, ropeUp: 2352, privateUp: 2353, sacks: 2356, bush: 2358, barrel: 2359, chestShut: 2361, chest: 2360, brick: 2362, pan: 2363 };
/** Under the first winch are the root, the bricks and the tablet; under the private one, the man with the chest key (tying its rope lands him in the wrong cave once). */
export const AT = {
    seers: { x: 2726, z: 3491 }, varrock: { x: 3253, z: 3421 }, curator: { x: 3255, z: 3446 }, examiner: { x: 3362, z: 3342 }, expert: { x: 3356, z: 3334 }, workman: { x: 3370, z: 3386 }, guide: { x: 3376, z: 3378 }, tray: { x: 3369, z: 3379 }, pan: { x: 3377, z: 3375 },
    bush: { x: 3358, z: 3372 }, green: { x: 3362, z: 3399 }, orange: { x: 3361, z: 3410 }, purple: { x: 3359, z: 3421 }, sacks: { x: 3359, z: 3399 }, soil: { x: 3351, z: 3410 }, winch: { x: 3353, z: 3416 }, privateWinch: { x: 3370, z: 3427 }, chest: { x: 3373, z: 3379 }, barrel: { x: 3364, z: 3380 },
    caveman: { x: 3353, z: 9820 }, root: { x: 3365, z: 9829 }, brick: { x: 3379, z: 9826 }, tablet: { x: 3374, z: 9747 },
};
const RIGHT = [
    /Can I take an exam/i, /Yes, I certainly am/i, /I am ready for the (next|last) exam/i,
    /study of the earth, its contents/i, /All that have passed the appropriate/i, /Gloves and boots to be worn at all times; proper/i,
    /Samples taken in rough form/i, /Finds must be carefully handled/i, /Always handle with care; strike/i,
    /Samples cleaned, and carried only in specimen jars/i, /Brush carefully and slowly/i, /Handle bones very carefully/i,
];
const COLOURS = ['green', 'purple', 'orange'] as const;
type Colour = typeof COLOURS[number];
export type Step = 'start' | 'letter' | 'exam' | 'impress' | 'blast' | 'ignite' | 'tablet';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/look for an interesting find in the secret room/i.test(text)) return 'tablet';
    if (/ignite the explosive compound/i.test(text)) return 'ignite';
    if (/investigate the dig shafts/i.test(text)) return 'blast';
    if (/find from the site to impress/i.test(text)) return 'impress';
    if (/study for my (first|second|third) exam/i.test(text)) return 'exam';
    if (/letter/i.test(text)) return 'letter';
    if (/I can start this quest/i.test(text)) return 'start';
    throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, held, slot, near, go, use, talk, listen, pickUp } = q;
    const inCave = () => me().worldZ > 9000;
    async function chat(who: keyof typeof NPC, at: Pt, answers: RegExp[] = []) { await go(at, `the ${who}`, 4); const said = await talk(NPC[who], who, answers); await listen(() => false, answers); return said; }
    async function out() { if (inCave()) for (const id of [LOC.ropeUp, LOC.privateUp]) if (inCave()) await use(id, 'the rope up', () => !inCave()).catch(() => {}); }
    async function there() { await out(); if (!near(AT.winch, 100)) { await q.tele('varrock'); } }
    async function kit() {
        if (held(ITEM.pestle)) return;
        await q.tele('camelot');
        await q.pack(AT.seers, [[ITEM.pestle, 1], [ITEM.vial, 1], [ITEM.tinderbox, 1], [ITEM.charcoal, 1], [ITEM.rawOpal, 1], [ITEM.chisel, 1], [ITEM.coins, 500], [ITEM.law, 6], [ITEM.air, 30], [ITEM.fire, 6], [ITEM.shark, 4]],
            [[ITEM.rope, 2], ITEM.trowel, ITEM.brush, ITEM.jar, ITEM.tray, ITEM.letter, ITEM.stamped, ITEM.scroll, ITEM.root, ITEM.powder, ITEM.nitrate, ITEM.liquid, ITEM.nitro, ITEM.ground, ITEM.mix1, ITEM.mix2, ITEM.compound, ITEM.tablet]);
        await sdk.sendUseItemOnItem(slot(ITEM.chisel)!.slot, slot(ITEM.rawOpal)!.slot); await sdk.waitForCondition(() => held(ITEM.opal), 8_000);
        await sdk.sendDropItem(slot(ITEM.chisel)!.slot);
    }
    /** Pickpockets the workmen: they carry the brush, the ropes and the green student's rock. */
    async function rob(ok: () => boolean, what: string) {
        await go(AT.workman, 'the workmen', 4);
        for (let i = 0; i < 150 && !ok(); i++) {
            await q.eat(40);
            for (const junk of [952, 1059, 1925]) if (held(junk)) await sdk.sendDropItem(slot(junk)!.slot);
            const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.workman).sort((a, b) => a.distance - b.distance)[0];
            if (!n) { await go(AT.workman, 'the workmen', 2); continue; }
            await sdk.sendInteractNpc(n.index, 3); await sdk.waitForTicks(5);
            if (sdk.getState()!.dialog.isOpen) await h.chat();
        }
        if (!ok()) throw new Error(`the workmen have no ${what}`);
    }
    async function pan() {
        if (!held(ITEM.tray)) await pickUp(ITEM.tray, AT.tray, 'the panning tray');
        for (let i = 0; i < 120 && !held(ITEM.orangeRock); i++) {
            if (held(ITEM.mud)) { await sdk.sendUseItem(slot(ITEM.mud)!.slot, 2); await sdk.waitForTicks(3); await h.chat(); continue; }
            await go(AT.pan, 'the river', 1); await use(LOC.pan, 'the river', () => held(ITEM.mud), [/OK, forget it/i]);
        }
        if (!held(ITEM.orangeRock)) throw new Error('no rock in the river');
    }
    async function student(c: Colour, first: boolean, third: boolean) {
        const said = await chat(c, AT[c]);
        if (!first && !(third && c === 'purple') || first && /have learned|I've learned|latest notes/i.test(said)) return;   // helped already
        if (first && c === 'green' && !held(ITEM.greenRock)) await rob(() => held(ITEM.greenRock), 'rock sample');
        if (first && c === 'purple' && !held(ITEM.purpleRock)) { await go(AT.bush, 'the bush', 1); await use(LOC.bush, 'the bush', () => held(ITEM.purpleRock)); }
        if (first && c === 'orange') { if (!teaGiven) { await tea(); teaGiven = true; } await pan(); }
        await chat(c, AT[c]);
    }
    let teaGiven = false;
    /** The guide won't let him pan until they have had a cup of tea: the Varrock tea stall has it. */
    async function tea() {
        await q.buy(ITEM.tea, 1, { x: 3270, z: 3411 }, /^tea seller$/i, /cup of tea/i);
        await chat('guide', AT.guide);
    }

    let text = '';
    await q.follow<Step>(async () => readJournal(text = await q.journal(JOURNAL)), {
        async start() { await kit(); await there(); await chat('examiner', AT.examiner, RIGHT); },
        async letter() {
            await kit(); await there();
            if (!held(ITEM.stamped)) {
                if (!held(ITEM.letter)) await chat('examiner', AT.examiner, [/I have lost the letter/i]);
                if (!near(AT.curator, 60)) await q.tele('varrock');
                await chat('curator', AT.curator);
            }
            await chat('examiner', AT.examiner, RIGHT);
        },
        async exam() {
            await kit(); await there();
            const first = /study for my first exam/i.test(text), third = /study for my third exam/i.test(text);
            if (!/talk to the Examiner to take my/i.test(text)) for (const c of COLOURS) await student(c, first, third);
            await chat('examiner', AT.examiner, RIGHT);
        },
        async impress() {
            await kit(); await there();
            if (!held(ITEM.scroll)) {
                if (!held(ITEM.talisman)) {
                    if (!held(ITEM.trowel)) await chat('examiner', AT.examiner, [/lost my trowel/i]);
                    if (!held(ITEM.brush)) await rob(() => held(ITEM.brush), 'specimen brush');
                    if (!held(ITEM.jar)) { await go(AT.sacks, 'the sacks', 1); await use(LOC.sacks, 'the sacks', () => held(ITEM.jar)); }
                    const keep = new Set<number>(Object.values(ITEM));
                    for (let i = 0; i < 200 && !held(ITEM.talisman); i++) {
                        for (const it of sdk.getInventory().filter(it => !keep.has(it.id))) await sdk.sendDropItem(it.slot);
                        await go(AT.soil, 'the level 3 dig', 2);
                        const l = (await sdk.scanNearbyLocs(4)).filter(l => l.id >= 2376 && l.id <= 2378).sort((a, b) => a.distance - b.distance)[0];
                        if (l) await sdk.sendUseItemOnLoc(slot(ITEM.trowel)!.slot, l.x, l.z, l.id);
                        await sdk.waitForTicks(9); if (sdk.getState()!.dialog.isOpen) await h.chat();
                    }
                    if (!held(ITEM.talisman)) throw new Error('no talisman in the soil');
                }
                await go(AT.expert, 'the expert', 3); await q.useOn(slot(ITEM.talisman)!.slot, sdk.getNearbyNpcs().find(n => n.id === NPC.expert)!); await listen(() => false);
            }
            await go(AT.workman, 'the workmen', 4); await q.useOn(slot(ITEM.scroll)!.slot, sdk.getNearbyNpcs().filter(n => n.id === NPC.workman).sort((a, b) => a.distance - b.distance)[0]!); await listen(() => false);
        },
        async blast() {
            await kit(); await there();
            const down = async (winch: number, at: Pt) => {
                if (inCave()) return;
                await go(at, 'the winch', 1);
                const l = (await sdk.scanNearbyLocs(8)).find(l => l.id === winch); if (l) await sdk.sendInteractLoc(l.x, l.z, winch, 1);
                await sdk.waitForCondition(inCave, 8_000).catch(() => {});
                if (inCave()) return;
                if (!held(ITEM.rope)) { await rob(() => held(ITEM.rope), 'rope'); await go(at, 'the winch', 1); }
                await use(winch, 'the winch', inCave, [], ITEM.rope).catch(() => {});
                if (!inCave()) await use(winch, 'the winch', inCave);   // tied, but one shaft wants a second click to climb down
            };
            if (!held(ITEM.compound)) {
                if (!held(ITEM.mix2)) {
                    if (!held(ITEM.mix1)) {
                        if (!held(ITEM.powder) && !held(ITEM.nitrate)) {
                            if (!held(ITEM.chestKey)) { await down(LOC.privateWinch, AT.privateWinch); if (me().worldX > 3362) { await out(); await down(LOC.privateWinch, AT.privateWinch); } await chat('caveman', AT.caveman, [/invited to research here/i, /find a chest key/i, /suppose I could use it/i, /^Please\?/i, /Aww/i, /Pretty please/i]); await out(); }
                            await go(AT.chest, 'the chest', 1); await use(LOC.chestShut, 'the chest', () => !held(ITEM.chestKey), [], ITEM.chestKey); await use(LOC.chest, 'the open chest', () => held(ITEM.powder));
                        }
                        if (!held(ITEM.liquid) && !held(ITEM.nitro)) {
                            if (!held(ITEM.trowel)) await chat('examiner', AT.examiner, [/lost my trowel/i]);
                            await go(AT.barrel, 'the barrel', 1); const b = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.barrel)!;
                            await sdk.sendUseItemOnLoc(slot(ITEM.trowel)!.slot, b.x, b.z, b.id); await sdk.waitForTicks(4); await h.chat();
                            await use(LOC.barrel, 'the barrel', () => held(ITEM.liquid), [], ITEM.vial);
                        }
                        for (const [raw, known] of [[ITEM.powder, ITEM.nitrate], [ITEM.liquid, ITEM.nitro]] as const) if (!held(known)) {
                            await go(AT.expert, 'the expert', 3); await q.useOn(slot(raw)!.slot, sdk.getNearbyNpcs().find(n => n.id === NPC.expert)!); await listen(() => held(known));
                        }
                        await q.mix(ITEM.nitrate, ITEM.nitro, ITEM.mix1);
                    }
                    if (!held(ITEM.ground)) await q.mix(ITEM.pestle, ITEM.charcoal, ITEM.ground);
                    await q.mix(ITEM.ground, ITEM.mix1, ITEM.mix2);
                }
                if (!held(ITEM.root)) { await down(LOC.winch, AT.winch); await pickUp(ITEM.root, AT.root, 'the arcenia root'); }
                await q.mix(ITEM.root, ITEM.mix2, ITEM.compound);
            }
            await down(LOC.winch, AT.winch); await go(AT.brick, 'the bricks', 0);
            await use(LOC.brick, 'the bricks', () => !held(ITEM.compound), [], ITEM.compound); await listen(() => false);
        },
        async ignite() {
            if (!inCave()) { await kit(); await there(); await go(AT.winch, 'the winch', 1); await use(LOC.winch, 'the winch', inCave); }
            await go(AT.brick, 'the bricks', 0); await use(LOC.brick, 'the bricks', () => me().worldZ < 9790, [], ITEM.tinderbox); await sdk.waitForTicks(6); await listen(() => false);
        },
        async tablet() {
            if (!held(ITEM.tablet)) {
                if (!inCave()) { await kit(); await there(); await go(AT.winch, 'the winch', 1); await use(LOC.winch, 'the winch', inCave); }
                await pickUp(ITEM.tablet, AT.tablet, 'the stone tablet');
            }
            await there(); await go(AT.expert, 'the expert', 3); await q.useOn(slot(ITEM.tablet)!.slot, sdk.getNearbyNpcs().find(n => n.id === NPC.expert)!); await listen(() => false);
        },
    });
}, { timeout: 3 * 60 * 60_000 });
if (import.meta.main) await main();
