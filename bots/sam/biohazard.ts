import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Biohazard, the second of the four quests before the elf lands (clue 3564: Lord Iorwerth). Plague City comes first.
// The journal says how far he is, so nothing is saved here and it picks up wherever it stopped.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/biohazard.ts
//   status  read the journal and say what comes next      go  carry on to the end

export const ITEM = {
    coins: 995, law: 563, air: 556, shark: 385, feed: 422, pigeons: 424, apple: 1984, gown: 430, key: 423, distillator: 420,
    honey: 416, broline: 417, ethenea: 415, sample: 418, paper: 419, priestTop: 426, priestBottom: 428,
};
export const LOC = {
    feedShut: 2056, feedOpen: 2057, tower: 2067, fence: 2068, cauldron: 2043, gownShut: 2062, gownOpen: 2063, hqDoor: 2036, hqUp: 1738, hqDown: 1740, sickDoor: 2034, gateL: 2058, gateR: 2060, crate: 2064,
    guidorDoor: 2032, castleUp: 1722, varrockGate: 2050,
};
export const NPC = { elena: 335, jerico: 366, omart: 350, kilron: 349, sick: 370, chemist: 367, chancy: 338, hops: 340, vinci: 336, chancy2: 339, hops2: 341, vinci2: 337, guidor: 343, lathas: 364, robes: 554 };
export const JOURNAL = 7352;
/** Who carries which vial. Any other pairing loses it. */
const ERRANDS = [[NPC.chancy, NPC.chancy2, ITEM.honey, /liquid honey/i], [NPC.hops, NPC.hops2, ITEM.broline, /sulphuric broline/i], [NPC.vinci, NPC.vinci2, ITEM.ethenea, /ethenea/i]] as const;
const p = (x: number, z: number): Pt => ({ x, z });
export const AT = {
    bank: p(2615, 3332), elena: p(2591, 3336), jerico: p(2612, 3325), pigeons: p(2618, 3324), tower: p(2561, 3300), omart: p(2559, 3265), kilron: p(2556, 3267),
    apple: p(2535, 3333), fence: p(2541, 3331), nurse: p(2519, 3276), hq: p(2551, 3320), chemist: p(2933, 3211), boys: p(2933, 3218), varrock: p(3253, 3420), robes: p(3281, 3398), inn: p(3270, 3390), guidor: p(3282, 3382),
    camelot: p(2757, 3478), castle: p(2572, 3296),
};

// ---- Decisions, without a bot (biohazard.test.ts) ----
export type Step = 'start' | 'jerico' | 'feed' | 'pigeons' | 'cross' | 'stew' | 'crate' | 'return' | 'chemist' | 'guidor' | 'report' | 'king' | 'done';
/** The newest journal line decides: the old ones stay on the page. */
const LINES: [RegExp, Step][] = [
    [/QUEST COMPLETE/, 'done'], [/need to confront the/i, 'king'], [/findings were very interesting/i, 'report'], [/must smuggle the items/i, 'guidor'], [/Elena's asked me to take/i, 'chemist'],
    [/Now I can return the distillator|mislaid the distillator/i, 'return'], [/unkindly poisoned/i, 'crate'], [/Somewhere in this city is/i, 'stew'], [/surrounded by flapping pigeons/i, 'cross'],
    [/chucked some birdfeed/i, 'pigeons'], [/Omart will be able to get me over/i, 'feed'], [/need to talk to Jerico/i, 'jerico'], [/I can start this quest/i, 'start'],
];
export function readJournal(text: string): Step {
    const hit = LINES.find(([re]) => re.test(text));
    if (!hit) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return hit[1];
}
export const isWest = (a: Pt) => a.x >= 2460 && a.x <= 2557 && a.z >= 3264 && a.z <= 3336;
/** A teleport destroys the plague sample, so none of them between Elena and Guidor. */
export const mayTeleport = (step: Step) => step === 'report' || step === 'king';

// ---- The bot ----
const main = () => runScript(async ({ bot, sdk }) => {
    const { h, me, near, slot, held, last, dead, go, journal, listen, use, talk, strip, take } = questing(bot, sdk);
    const STEP = process.env.STEP ?? 'status', west = () => isWest({ x: me().worldX, z: me().worldZ });
    const read = async () => readJournal(await journal(JOURNAL));
    const pickUp = async (id: number, spot: Pt, what: string) => {
        for (let i = 0; i < 8 && !held(id); i++) {
            await go(spot, what, 2);
            const g = sdk.getGroundItems().find(g => g.id === id);
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(10);
        }
        if (!held(id)) throw new Error(`no ${what}`);
    };
    /** Opens a cupboard and takes what's in it. */
    const cupboard = async (shut: number, open: number, id: number, what: string) => {
        const seen = async () => (await sdk.scanNearbyLocs(8)).find(l => l.id === shut || l.id === open);
        for (let i = 0; i < 6 && !held(id); i++) {
            const l = await seen();
            if (!l) throw new Error(`no ${what}`);
            await sdk.sendInteractLoc(l.x, l.z, l.id, 1);
            await sdk.waitForCondition(s => held(id) || s.dialog.isOpen, 4_000).catch(() => {});
            await h.chat();
        }
        if (!held(id)) throw new Error(`nothing in ${what}: ${last()}`);
    };
    const wear = async (id: number) => {
        const on = () => sdk.getEquipment().some(e => e.id === id);
        for (let i = 0; i < 3 && !on(); i++) { if (!held(id)) throw new Error(`no item ${id} to wear`); await bot.equipItem(slot(id)!); }
        if (!on()) throw new Error(`item ${id} is not on`);
    };
    const upstairs = () => me().level === 1;
    /** Over the wall by the rope ladder, either way. */
    async function cross(to: 'east' | 'west') {
        if (west() === (to === 'west')) return;
        if (to === 'west') { await go(AT.omart, 'Omart', 3); await talk(NPC.omart, 'Omart', [/lets do it/i]); }
        else { await leaveHq(); await go(AT.kilron, 'Kilron', 3); await talk(NPC.kilron, 'Kilron', [/yes i do/i]); }
        const over = () => west() === (to === 'west');
        // The first time, Omart stops talking for several ticks while he fetches the ladder.
        await listen(over);
        if (west() !== (to === 'west')) throw new Error(`still on the wrong side of the wall at ${h.pos()}`);
        console.log(`over the wall: ${h.pos()}`);
    }
    const inHq = () => me().level === 0 && me().worldX >= 2542 && me().worldX <= 2557 && me().worldZ >= 3321 && me().worldZ <= 3327;
    async function leaveHq() {
        if (upstairs()) {
            if (me().worldX >= 2552) await use(LOC.gateL, 'the gate', () => me().worldX <= 2551);
            if (me().worldX >= 2547) await use(LOC.sickDoor, "the sick room's door", () => me().worldX <= 2546);
            await use(LOC.hqDown, 'the stairs', () => !upstairs());
        }
        if (inHq() && me().worldX <= 2547) {   // the stair room's open door swings across the way out: step through, close it
            await go(p(2547, 3325), 'the stair room door', 0);
            const door = (await sdk.scanNearbyLocs(3)).find(l => l.x === 2547 && l.z === 3325 && /^door$/i.test(l.name));
            if (door) { await sdk.sendInteractLoc(door.x, door.z, door.id, 1); await sdk.waitForTicks(3); }
        }
        if (inHq()) await go(p(2551, 3321), 'the door', 1);   // the walk may already open it and step out
        if (inHq()) { await use(LOC.hqDoor, 'the door', () => !inHq()); }
    }
    async function pack() {
        await go(AT.bank, 'the bank', 3);
        await strip();
        await take(ITEM.coins, 1000); await take(ITEM.law, 2); await take(ITEM.air, 10); await take(ITEM.shark, 5);
        for (const id of [ITEM.feed, ITEM.pigeons, ITEM.gown, ITEM.key, ITEM.distillator, ITEM.honey, ITEM.broline, ITEM.ethenea, ITEM.sample, ITEM.paper, ITEM.priestTop, ITEM.priestBottom]) await take(id, 1, false);
        await bot.closeBank();
    }

    // ---- The quest ----
    const steps: Record<Exclude<Step, 'done'>, () => Promise<unknown>> = {
        start: async () => { await go(AT.elena, 'Elena', 3); await talk(NPC.elena, 'Elena', [/try to retrieve it/i]); },
        jerico: async () => { await go(AT.jerico, 'Jerico', 3); await talk(NPC.jerico, 'Jerico'); },
        feed: async () => {
            if (!held(ITEM.feed)) { await go(AT.jerico, 'Jerico', 2); await cupboard(LOC.feedShut, LOC.feedOpen, ITEM.feed, "Jerico's cupboard"); }
            if (!held(ITEM.pigeons)) await pickUp(ITEM.pigeons, AT.pigeons, 'pigeons');
            await go(AT.tower, 'the watchtower', 1);
            await use(LOC.tower, 'the watchtower', () => !held(ITEM.feed), [], ITEM.feed);
            await sdk.waitForTicks(4);
        },
        pigeons: async () => {
            if (!held(ITEM.pigeons)) await pickUp(ITEM.pigeons, AT.pigeons, 'pigeons');
            await go(AT.tower, 'the watchtower', 1);
            for (let i = 0; i < 4 && held(ITEM.pigeons); i++) { await sdk.sendUseItem(slot(ITEM.pigeons)!.slot, 1); await sdk.waitForCondition(() => !held(ITEM.pigeons), 5_000).catch(() => {}); }
            await sdk.waitForTicks(5);
        },
        cross: () => cross('west'),
        stew: async () => {
            await cross('west');
            if (!held(ITEM.apple)) await pickUp(ITEM.apple, AT.apple, 'rotten apple');
            const inYard = () => me().worldX >= 2542 && me().worldZ >= 3328;
            if (!inYard()) { await go(AT.fence, 'the fence', 1); await use(LOC.fence, 'the fence', inYard); }
            await use(LOC.cauldron, 'the cauldron', () => !held(ITEM.apple), [], ITEM.apple);
            await sdk.waitForTicks(6);
            await use(LOC.fence, 'the fence', () => !inYard());
        },
        crate: async () => {
            await cross('west');
            if (!upstairs()) {
                if (!inHq()) {
                    if (!held(ITEM.gown) && !sdk.getEquipment().some(e => e.id === ITEM.gown)) { await go(AT.nurse, "the nurse's hut", 2); await cupboard(LOC.gownShut, LOC.gownOpen, ITEM.gown, "the nurse's cupboard"); }
                    await wear(ITEM.gown);
                    await go(AT.hq, 'the mourners', 1);
                    await use(LOC.hqDoor, 'the door', inHq);
                }
                await go(p(2545, 3325), 'the stairs', 1);
                await use(LOC.hqUp, 'the stairs', upstairs);
            }
            if (me().worldX <= 2546) await use(LOC.sickDoor, "the sick room's door", () => me().worldX >= 2547);
            for (let i = 0; i < 20 && !held(ITEM.key); i++) {
                const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.sick && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
                if (n) await bot.attack(n);
                await sdk.waitForCondition(s => held(ITEM.key) || s.dialog.isOpen, 8_000).catch(() => {});
                await h.chat();
                if (dead()) throw new Error('DIED to a mourner');
            }
            if (!held(ITEM.key)) throw new Error(`no key from the mourner: ${last()}`);
            if (me().worldX <= 2551) await use(LOC.gateL, 'the gate', () => me().worldX >= 2552);
            await use(LOC.crate, 'the crate', () => held(ITEM.distillator));
        },
        return: async () => {
            if (!held(ITEM.distillator)) return steps.crate();   // it says the same line when he has lost it
            await cross('east');
            for (const e of [...sdk.getInventory()].filter(i => [ITEM.key, ITEM.gown, ITEM.pigeons, 425].includes(i.id))) await sdk.sendDropItem(e.slot);
            await sdk.waitForTicks(2);
            if (h.freeSlots() < 5) throw new Error('not enough room for the vials');
            await go(AT.elena, 'Elena', 3); await talk(NPC.elena, 'Elena');
            for (const id of [ITEM.honey, ITEM.broline, ITEM.ethenea, ITEM.sample]) if (!held(id)) throw new Error(`Elena did not give item ${id}`);
        },
        chemist: async () => { if (!held(ITEM.sample)) throw new Error('the plague sample is gone'); await go(AT.chemist, 'the chemist', 3); await talk(NPC.chemist, 'the chemist', [/elena's friend/i, /guy called guidor/i]); },
        guidor: async () => {
            const all = () => ERRANDS.every(([, , vial]) => held(vial));
            if (me().worldX < 3100) for (const [boy, , vial, says] of ERRANDS) if (held(vial)) {
                await go(AT.boys, 'the errand boys', 3); await talk(boy, 'errand boy', [says]);
                if (held(vial)) throw new Error('the errand boy did not take it');
            }
            if (!all()) {
                await go(AT.varrock, 'Varrock', 3);
                // A guard searches him for the vials at the gate, and talks while he does it.
                if (me().worldX < 3264) { await go(p(3263, 3405), 'the gate', 1); await use(LOC.varrockGate, 'the gate', () => me().worldX >= 3264); }
                if (!held(ITEM.priestTop) || !held(ITEM.priestBottom)) {
                    await go(AT.robes, 'the fancy dress shop', 3);
                    const n = sdk.getNearbyNpcs().find(n => n.id === NPC.robes);
                    if (!n || !(await bot.openShop(n)).success) throw new Error("the fancy dress shop won't open");
                    for (const id of [ITEM.priestTop, ITEM.priestBottom]) if (!held(id)) await bot.buyFromShop(sdk.getState()!.shop.shopItems.find(i => i.id === id)!, 1);
                    await bot.closeShop();
                }
                await go(AT.inn, 'the Dancing Donkey', 3);
                for (const [, boy, vial] of ERRANDS) if (!held(vial)) { await talk(boy, 'errand boy'); await sdk.waitForCondition(() => held(vial), 4_000).catch(() => {}); if (!held(vial)) throw new Error(`vial ${vial} did not arrive`); await h.chat(); }
            }
            for (const id of [ITEM.priestTop, ITEM.priestBottom]) await wear(id);
            await go(AT.guidor, "Guidor's door", 0);
            await use(LOC.guidorDoor, "Guidor's door", () => me().worldX >= 3283);
            await talk(NPC.guidor, 'Guidor', [/ask your assistance/i, /sent by your old pupil/i, /what does that mean/i]);
        },
        report: async () => { await go(AT.elena, 'Elena', 3); await talk(NPC.elena, 'Elena'); },
        king: async () => {
            if (!upstairs()) { await go(AT.castle, 'the castle', 2); await use(LOC.castleUp, 'the stairs', upstairs); }
            await go(p(2578, 3294), 'King Lathas', 3); await talk(NPC.lathas, 'King Lathas', [/i don't understand/i]);
            await sdk.waitForTicks(4); await bot.closeInterface();
        },
    };

    await bot.closeInterface();
    let step = await read();
    console.log(`next: ${step} | ${h.pos()} (${west() ? 'west' : 'east'}) | ${sdk.getInventory().map(i => i.name).join(', ')}`);
    if (STEP !== 'go') return;
    if (step === 'start') await pack();
    for (let same = 0; step !== 'done';) {
        if (mayTeleport(step) && me().worldX > 2800) for (let i = 0; i < 6 && !near(AT.camelot, 15); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(() => near(AT.camelot, 15), 5_000).catch(() => {}); }
        await steps[step]();
        const now = await read();
        same = now === step ? same + 1 : 0;
        console.log(`done: ${step}, next: ${now} | ${h.pos()} hp ${me().hp}`);
        if (same > 2) throw new Error(`no progress on ${step}: ${last()}`);
        step = now;
    }
    console.log(`QUEST DONE | ${h.pos()}`);
}, { timeout: 45 * 60_000 });

if (import.meta.main) await main();
