import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import type { Pt } from '../shared/lib';
import { questing } from '../shared/quest';

// Plague City, the first of the four quests before the elf lands (clue 3564: Lord Iorwerth).
// The journal says how far he is, so nothing is saved here and it picks up wherever it stopped. The clue stays in the bank.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/plague_city.ts
//   status  read the journal and say what comes next      go  carry on to the end

export const ITEM = {
    berries: 2126, water: 1929, bucket: 1925, spade: 952, rope: 954, dust: 1975, bar: 1973, snape: 231, milk: 1927, choc: 1977, pestle: 233, coins: 995, law: 563, air: 556,
    cure: 1504, scroll: 1505, mask: 1506, key: 1507, book: 1509, picture: 1510, warrant: 1503,
};
export const LOC = { mud: [2531, 2532], pile: 2533, pipe: 2541, holeShut: 2543, holeOpen: 2544, sink: 874, tedDoor: 2537, up: 2539, down: 2540, plagueDoor: 2535, barrel: 2530, cellar: 2522, cellarUp: 2523, cell: 2526, railing: 51 };
export const NPC = { edmond: 714, alrena: 710, jethick: 725, ted: 721, milli: 724, clerk: 713, bravek: 711, elena: 715, cow: 81 };
export const JOURNAL = 7372;
const p = (x: number, z: number): Pt => ({ x, z });
export const AT = {
    bank: p(2945, 3368), jatix: p(2899, 3428), cows: p(2919, 3288), snape: p(2907, 3295), wydin: p(3014, 3206), camelot: p(2757, 3478), berries: p(2667, 3494), railing: p(2661, 3500), inWood: p(2662, 3500), aemad: p(2613, 3292),
    edmond: p(2568, 3332), alrena: p(2574, 3333), picture: p(2576, 3333), sink: p(2617, 3324), pile: p(2561, 9737), pipe: p(2530, 9703),
    jethick: p(2540, 3304), ted: p(2531, 3327), plague: p(2533, 3273), hole: p(2529, 3304), clerk: p(2529, 3317), bravek: p(2535, 3314),
};

// ---- Decisions, without a bot (plague_city.test.ts) ----
export type Step = 'start' | 'alrena' | 'plan' | 'water' | 'dig' | 'rope' | 'pull' | 'jethick' | 'ted' | 'milli' | 'door' | 'office' | 'cure' | 'elena' | 'reward' | 'done';
/** The newest journal line decides: the old ones stay on the page. */
const LINES: [RegExp, Step][] = [
    [/QUEST COMPLETE/, 'done'], [/go and talk to Edmond again/i, 'reward'], [/get into the Plague House and find/i, 'elena'], [/need to bring Bravek the/i, 'cure'], [/need clearance from either/i, 'office'],
    [/need to get access to the/i, 'door'], [/daughter Milli may have seen/i, 'milli'], [/I've spoken to Jethick, he thinks/i, 'ted'], [/old family friend named/i, 'jethick'], [/tied a rope to the sewer grill/i, 'pull'],
    [/find a way out of the sewers/i, 'rope'], [/Now I need to dig a tunnel/i, 'dig'], [/need to use Water to soften/i, 'water'], [/need to talk to Edmond about getting/i, 'plan'], [/need to get some Dwellberries/i, 'alrena'], [/I can start this quest/i, 'start'],
];
export function readJournal(text: string): Step {
    const hit = LINES.find(([re]) => re.test(text));
    if (!hit) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return hit[1];
}
const ORDER: Step[] = LINES.map(l => l[1]).reverse();
const until = (step: Step, end: Step) => ORDER.indexOf(step) <= ORDER.indexOf(end);
/** What he should set out with and doesn't have. */
export function missing(step: Step, held: (id: number) => boolean): number[] {
    const need: [number, Step][] = [[ITEM.spade, 'dig'], [ITEM.berries, 'alrena'], [ITEM.rope, 'rope'], [ITEM.cure, 'cure']];
    const out = need.filter(([id, end]) => until(step, end) && !held(id)).map(([id]) => id);
    if (until(step, 'water') && !held(ITEM.bucket) && !held(ITEM.water)) out.push(ITEM.bucket);
    return out;
}
export type Place = 'east' | 'west' | 'sewer' | 'cellar';
export function where(a: Pt): Place {
    if (a.z >= 9660 && a.z <= 9685 && a.x >= 2530 && a.x <= 2545) return 'cellar';
    if (a.z >= 9600) return 'sewer';
    return a.x >= 2460 && a.x <= 2557 && a.z >= 3264 && a.z <= 3336 ? 'west' : 'east';
}
export const placeFor = (step: Step): Place => step === 'rope' || step === 'pull' ? 'sewer' : until('jethick', step) && step !== 'reward' && step !== 'done' ? 'west' : 'east';

// ---- The bot ----
const main = () => runScript(async ({ bot, sdk }) => {
    const { h, me, near, slot, held, last, go, journal, use, talk, strip, take, buy } = questing(bot, sdk);
    const STEP = process.env.STEP ?? 'status', at = () => where({ x: me().worldX, z: me().worldZ });
    const inHouse = () => me().level === 0 && me().worldZ <= 3271 && me().worldZ >= 3267 && me().worldX >= 2532 && me().worldX <= 2541;
    const read = async () => readJournal(await journal(JOURNAL));
    const mix = async (a: number, b: number, made: number) => {
        for (let i = 0; i < 4 && !held(made); i++) { await sdk.sendUseItemOnItem(slot(a)!.slot, slot(b)!.slot); await sdk.waitForCondition(s => held(made) || s.dialog.isOpen, 4_000).catch(() => {}); await h.chat(); }
        if (!held(made)) throw new Error(`could not make item ${made}: ${last()}`);
    };
    const pickUp = async (id: number, spots: Pt[], what: string) => {
        for (let i = 0; i < 6 && !held(id); i++) {
            await go(spots[i % spots.length]!, what, 2);
            const g = sdk.getGroundItems().find(g => g.id === id);
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(5);
        }
        if (!held(id)) throw new Error(`no ${what}`);
    };

    // ---- Shopping: Falador's bank, the cows and grass by the Crafting Guild, Port Sarim, then Camelot for the berries and Ardougne for the rope ----
    async function gather(step: Step) {
        const lacks = (id: number) => missing(step, held).includes(id);
        if (lacks(ITEM.spade) || lacks(ITEM.bucket) || lacks(ITEM.cure) && !held(ITEM.pestle) && !held(ITEM.dust)) {
            await go(AT.bank, 'the bank', 3);
            await strip();
            await take(ITEM.spade, 1); await take(ITEM.bucket, 2); await take(ITEM.pestle, 1, false); await take(ITEM.coins, 1000); await take(ITEM.law, 2); await take(ITEM.air, 10);
            for (const id of [ITEM.berries, ITEM.rope, ITEM.cure, ITEM.mask, ITEM.picture]) await take(id, 1, false);
            await bot.closeBank();
        }
        if (lacks(ITEM.cure)) {
            if (!held(ITEM.pestle) && !held(ITEM.dust) && !held(ITEM.choc)) await buy(ITEM.pestle, 1, AT.jatix, /^jatix$/i, /^pestle and mortar$/i);
            if (!held(ITEM.milk) && !held(ITEM.choc)) {
                await go(AT.cows, 'the cows', 4);
                for (let i = 0; i < 6 && !held(ITEM.milk); i++) {
                    const cow = sdk.getNearbyNpcs().filter(n => n.id === NPC.cow).sort((a, b) => a.distance - b.distance)[0];
                    if (cow) await bot.useItemOnNpc(slot(ITEM.bucket)!, cow); else await sdk.waitForTicks(3);
                    await sdk.waitForCondition(() => held(ITEM.milk), 4_000).catch(() => {});
                }
                if (!held(ITEM.milk)) throw new Error(`no milk: ${last()}`);
            }
            if (!held(ITEM.snape)) await pickUp(ITEM.snape, [AT.snape], 'snape grass');
            if (!held(ITEM.choc)) {
                if (!held(ITEM.dust) && !held(ITEM.bar)) {
                    await go(AT.wydin, "Wydin's shop", 3);
                    if (!(await bot.openShop(/^wydin$/i)).success) throw new Error("Wydin's shop won't open");
                    await bot.buyFromShop(/^chocolate bar$/i, 1); await bot.closeShop();
                }
                if (!held(ITEM.dust)) await mix(ITEM.pestle, ITEM.bar, ITEM.dust);
                await mix(ITEM.dust, ITEM.milk, ITEM.choc);
            }
            await mix(ITEM.snape, ITEM.choc, ITEM.cure);
        }
        if (lacks(ITEM.berries)) {
            for (let i = 0; i < 6 && !near(AT.camelot, 150); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(() => near(AT.camelot, 15), 5_000).catch(() => {}); }
            // McGrubor's gate stays shut: in and out by the loose railing at the back.
            const inWood = () => me().worldX >= 2662;
            await go(AT.railing, 'the loose railing', 1); await use(LOC.railing, 'the loose railing', inWood);
            await pickUp(ITEM.berries, [AT.berries], 'dwellberries');
            await go(AT.inWood, 'the loose railing', 1); await use(LOC.railing, 'the loose railing', () => !inWood());
        }
        if (lacks(ITEM.rope)) {
            await go(AT.aemad, "Aemad's shop", 3);
            if (!(await bot.openShop(/^aemad$/i)).success) throw new Error("Aemad's shop won't open");
            await bot.buyFromShop(/^rope$/i, 1); await bot.closeShop();
        }
        const left = missing(step, held);
        if (left.length) throw new Error(`still missing items ${left}`);
        console.log(`packed: ${sdk.getInventory().map(i => i.name + (i.count > 1 ? ` x${i.count}` : '')).join(', ')}`);
    }

    // ---- Getting between the two halves of the city ----
    const mud = (l: { id: number }) => LOC.mud.includes(l.id);
    async function onMud(item: number, ok: () => boolean) {
        await go(AT.edmond, "Edmond's garden", 2);
        for (let i = 0; i < 5 && !ok(); i++) {
            const patch = (await sdk.scanNearbyLocs(8)).find(mud);
            if (!patch) throw new Error('no mud patch');
            await sdk.sendUseItemOnLoc(slot(item)!.slot, patch.x, patch.z, patch.id);
            await sdk.waitForCondition(s => ok() || s.dialog.isOpen, 6_000).catch(() => {});
            await h.chat();
        }
        if (!ok()) throw new Error(`the mud patch did nothing: ${last()}`);
    }
    async function mask() {
        if (sdk.getEquipment().some(e => e.id === ITEM.mask)) return;
        await bot.equipItem(slot(ITEM.mask)!);
        if (!sdk.getEquipment().some(e => e.id === ITEM.mask)) throw new Error('the gas mask is not on');
    }
    async function travel(to: Place) {
        for (let i = 0; i < 6 && at() !== to; i++) {
            const from = at();
            if (from === 'cellar') await use(LOC.cellarUp, 'the cellar stairs', () => at() === 'west');
            else if (from === 'east') await onMud(ITEM.spade, () => at() === 'sewer');
            else if (from === 'sewer' && to === 'west') { await mask(); await go(AT.pipe, 'the pipe', 2); await use(LOC.pipe, 'the pipe', () => at() === 'west'); }
            else if (from === 'sewer') { await go(AT.pile, 'the mud pile', 2); await use(LOC.pile, 'the mud pile', () => at() === 'east'); }
            else {
                if (me().level === 1) await use(LOC.down, 'the stairs', () => me().level === 0);
                if (inHouse()) await use(LOC.plagueDoor, 'the plague house door', () => !inHouse());
                await go(AT.hole, 'the manhole', 2);
                if (!(await sdk.scanNearbyLocs(6)).some(l => l.id === LOC.holeOpen)) { await sdk.sendInteractLoc(2529, 3303, LOC.holeShut, 1); await sdk.waitForTicks(4); }
                await use(LOC.holeOpen, 'the manhole', () => at() === 'sewer');
            }
            console.log(`${from} -> ${at()} ${h.pos()}`);
        }
        if (at() !== to) throw new Error(`could not get to the ${to} side from ${h.pos()}`);
    }

    // ---- The quest ----
    const steps: Record<Exclude<Step, 'done'>, () => Promise<unknown>> = {
        start: async () => { await go(AT.edmond, 'Edmond', 4); await talk(NPC.edmond, 'Edmond', [/what's happened to her/i, /can i help find her/i]); },
        alrena: async () => { await go(AT.alrena, 'Alrena', 2); await talk(NPC.alrena, 'Alrena'); },
        plan: async () => { if (!held(ITEM.picture)) await pickUp(ITEM.picture, [AT.picture], "Elena's picture"); await go(AT.edmond, 'Edmond', 4); await talk(NPC.edmond, 'Edmond'); },
        water: async () => {
            for (const n = () => sdk.getInventory().filter(i => i.id === ITEM.bucket); n().length;) {
                await go(AT.sink, 'the sink', 3);
                const before = n().length;
                await bot.useItemOnLoc(n()[0]!, (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.sink)!);
                await sdk.waitForCondition(() => n().length < before, 4_000).catch(() => {});
                if (n().length === before) throw new Error(`the bucket won't fill: ${last()}`);
            }
            await onMud(ITEM.water, () => !held(ITEM.water));
        },
        dig: () => onMud(ITEM.spade, () => at() === 'sewer'),
        rope: async () => { await go(AT.pipe, 'the pipe', 2); await use(LOC.pipe, 'the grill', () => !held(ITEM.rope), [], ITEM.rope); },
        pull: () => talk(NPC.edmond, 'Edmond'),
        jethick: async () => { await go(AT.jethick, 'Jethick', 5); await talk(NPC.jethick, 'Jethick', [/looking for a woman/i]); },
        ted: async () => { await go(AT.ted, "Ted's door", 1); await use(LOC.tedDoor, "Ted's door", () => me().worldZ >= 3329); await talk(NPC.ted, 'Ted'); },
        milli: async () => {
            if (me().level === 0) { if (me().worldZ < 3329) { await go(AT.ted, "Ted's door", 1); await use(LOC.tedDoor, "Ted's door", () => me().worldZ >= 3329); } await use(LOC.up, 'the stairs', () => me().level === 1); }
            await talk(NPC.milli, 'Milli');
            await use(LOC.down, 'the stairs', () => me().level === 0);
            await use(LOC.tedDoor, "Ted's door", () => me().worldZ <= 3328);
        },
        door: async () => {
            await go(AT.plague, 'the plague house', 1);
            await sdk.sendInteractLoc(2533, 3272, LOC.plagueDoor, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {});
            await h.chat([/kidnap victim is in here/i, /want to check anyway/i]);
        },
        // The journal says the same before and after the clerk; he just waves him through the second time.
        office: async () => {
            // The clerk only asks him when Bravek is within 7 tiles of Sam.
            const close = () => sdk.getNearbyNpcs().some(n => n.id === NPC.bravek && Math.max(Math.abs(n.x - me().worldX), Math.abs(n.z - me().worldZ)) <= 6);
            for (let i = 0, said = ''; !/they can come in|will see you now/i.test(said); i++) {
                if (i > 8) throw new Error('the clerk never got through to Bravek');
                await go(AT.clerk, 'the clerk', 0);
                await sdk.waitForCondition(close, 30_000).catch(() => {});
                said = await talk(NPC.clerk, 'the clerk', [/need permission to enter/i, /surely you don't let/i, /can i speak to bravek/i, /this is urgent/i]);
            }
            await go(AT.bravek, 'Bravek', 3); await talk(NPC.bravek, 'Bravek', [/really important though/i, /what is in the cure/i]);
        },
        cure: async () => { await go(AT.bravek, 'Bravek', 3); await talk(NPC.bravek, 'Bravek', [/won't listen to me/i]); },
        elena: async () => {
            if (at() === 'west' && !inHouse()) {
                if (!held(ITEM.warrant)) { await go(AT.bravek, 'Bravek', 3); await talk(NPC.bravek, 'Bravek', [/won't listen to me/i]); }
                await go(AT.plague, 'the plague house', 1); await use(LOC.plagueDoor, 'the plague house door', inHouse);
            }
            if (at() === 'west') { if (!held(ITEM.key)) await use(LOC.barrel, 'the barrel', () => held(ITEM.key)); await use(LOC.cellar, 'the cellar stairs', () => at() === 'cellar'); }
            if (me().worldX < 2540) await use(LOC.cell, 'the cell door', () => me().worldX >= 2540);
            await talk(NPC.elena, 'Elena');
            await use(LOC.cell, 'the cell door', () => me().worldX < 2540);
        },
        reward: async () => { await go(AT.edmond, 'Edmond', 4); await talk(NPC.edmond, 'Edmond'); await sdk.waitForTicks(4); await bot.closeInterface(); },
    };

    await bot.closeInterface();
    let step = await read();
    console.log(`next: ${step} | ${h.pos()} (${at()}) | missing ${missing(step, held).join(' ') || 'nothing'}`);
    if (STEP !== 'go') return;
    for (let same = 0; step !== 'done';) {
        if (missing(step, held).length && at() === 'east') await gather(step);
        if (step !== 'dig') { if (step !== 'elena' || at() !== 'cellar') await travel(placeFor(step)); }
        await steps[step]();
        const now = await read();
        same = now === step ? same + 1 : 0;
        console.log(`done: ${step}, next: ${now} | ${h.pos()}`);
        if (same > (step === 'water' ? 5 : 2)) throw new Error(`no progress on ${step}: ${last()}`);
        step = now;
    }
    console.log(`QUEST DONE | ${h.pos()} | ${sdk.getInventory().map(i => i.name).join(', ')}`);
}, { timeout: 45 * 60_000 });

if (import.meta.main) await main();
