import { runScript } from '../../sdk/runner';
import { morytania } from '../shared/morytania';
import { questing } from '../shared/quest';

// Nature Spirit, start to finish (needs Priest in Peril and The Restless Ghost). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/nature_spirit.ts
const JOURNAL = 8137;
const ITEM = { shark: 385, prayer2: 141, ghostspeak: 552, fire: 554, air: 556, earth: 557, law: 563, coins: 995, bar: 2355, sickle: 2961, mould: 2976, emptyPouch: 2957, pouch: 2958, blessed: 2963, bowl: 2964, mirror: 2966, journal: 2967, bloom: 2968, used: 2969, fungus: 2970 };
const NPC = { urhney: 458, drezel: 1049, filliman: 1050, hidden: 1052, ghast: 1053 };
const POTION = /^prayer potion/i;
const LOC = { furnace: 2781, gate: 3506, log: 3508, ripe: 3509, door: 3516, tree: 3517, altar: 3520, bridge: 3522, exit: 3525, nature: 3527, spirit: 3529 };
const AT = {
    seers: { x: 2724, z: 3493 }, silver: { x: 2657, z: 3314 }, urhney: { x: 3235, z: 3154 }, dommik: { x: 3321, z: 3193 }, furnace: { x: 3275, z: 3186 }, temple: { x: 3405, z: 3507 }, trapdoor: { x: 3423, z: 3485 }, drezel: { x: 3439, z: 9895 },
    gate: { x: 3444, z: 3460 }, logs: { x: 3413, z: 3360 }, bridge: { x: 3440, z: 3328 }, ritual: { x: 3440, z: 3335 }, bowl: { x: 3438, z: 3337 }, altar: { x: 3442, z: 9737 },
};

export type Step = 'start' | 'meet' | 'mirror' | 'journal' | 'help' | 'bless' | 'fungus' | 'stones' | 'grotto' | 'sickle' | 'harvest' | 'pouch' | 'ghasts' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/that I've killed the\W+three ghasts/i, 'finish'], [/kill\W+three ghasts/i, 'ghasts'], [/druid pouch/i, 'pouch'], [/natures bounty|make the swamp bloom/i, 'harvest'], [/silver sickle/i, 'sickle'],
        [/meet him in his\W+grotto/i, 'grotto'], [/find\W+something with faith/i, 'stones'], [/I've been blessed at the/i, 'fungus'], [/need to be\W+blessed/i, 'bless'], [/might need\W+my help/i, 'help'],
        [/looking for his journal/i, 'journal'], [/he's\W+actually\W+dead/i, 'mirror'], [/can't really communicate|need to look for\W+Filliman/i, 'meet'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, slot, go, use, talk, tele } = q, mory = morytania(bot, sdk);
    const grotto = () => me().worldZ > 9700 && me().worldZ < 9760 && me().worldX > 3425 && me().worldX < 3460;
    const inSwamp = () => me().worldZ < 3458 && me().worldZ > 3328 - 64 && me().worldX > 3392 && me().worldX < 3520;
    const camp = () => me().worldX > 3433 && me().worldX < 3451 && me().worldZ > 3330 && me().worldZ < 3346;
    const fungi = () => sdk.getInventory().filter(i => i.id === ITEM.fungus).length;
    let page = '';

    async function kit() {
        if (!near(AT.seers, 40)) await tele('camelot');
        await q.pack(AT.seers, [[ITEM.coins, 4000], [ITEM.law, 8], [ITEM.air, 40], [ITEM.fire, 4], [ITEM.earth, 4], [ITEM.shark, 8], [ITEM.prayer2, 3]], [ITEM.ghostspeak, ITEM.sickle, ITEM.bar, ITEM.mould, ITEM.emptyPouch, ITEM.pouch, ITEM.blessed, ITEM.mirror, ITEM.journal, ITEM.bloom, ITEM.used, ITEM.fungus]);
    }
    async function amulet() {
        if (sdk.getEquipment().some(e => e.id === ITEM.ghostspeak)) return;
        if (!held(ITEM.ghostspeak)) { await tele('lumbridge'); await go(AT.urhney, 'Father Urhney'); await talk(NPC.urhney, 'Father Urhney', [/I've lost the amulet/i]); }
        if (!held(ITEM.ghostspeak)) throw new Error(`no ghostspeak amulet: ${q.last()}`);
        await bot.equipItem(slot(ITEM.ghostspeak)!);
    }
    async function makeSickle() {
        if (held(ITEM.sickle) || held(ITEM.blessed)) return;
        if (!held(ITEM.bar)) { if (!near(AT.silver, 200)) await kit(); await q.buy(ITEM.bar, 1, AT.silver, /^silver merchant$/i, /^silver bar$/i); }
        await tele('lumbridge'); await q.buy(ITEM.mould, 1, AT.dommik, /^dommik$/i, /^sickle mould$/i);
        await go(AT.furnace, 'the furnace'); await use(LOC.furnace, 'the furnace', () => held(ITEM.sickle), [/silver sickle/i], ITEM.bar);
    }
    async function drezel(answers: RegExp[] = []) {
        if (!mory.below()) {
            await leaveCamp(); await toMorytania(); await go(AT.trapdoor, 'the trapdoor');
            for (let i = 0; i < 6 && !mory.below(); i++) {
                const t = (await sdk.scanNearbyLocs(6)).find(l => /^trapdoor$/i.test(l.name)); if (t) await bot.interactLoc(t, /open|climb-down/i);
                await sdk.waitForCondition(() => mory.below(), 4_000).catch(() => {});
            }
        }
        await go(AT.drezel, 'Drezel'); await talk(NPC.drezel, 'Drezel', answers); await q.listen(() => false);
    }
    async function toMorytania() {
        if (inSwamp()) { await go({ x: 3444, z: 3457 }, 'the swamp gate', 1); await use(LOC.gate, 'the swamp gate', () => me().worldZ >= 3458); }
        if (!mory.below() && !mory.there() && !near(AT.temple, 120)) { if (!held(ITEM.fire) || !held(ITEM.law)) await kit(); await amulet(); await tele('varrock'); }
        await mory.cross(true);
    }
    async function leaveCamp() {
        if (grotto()) { await use(LOC.exit, 'the way out', () => !grotto()); }
        if (camp()) await use(LOC.bridge, 'the bridge', () => !camp());
    }
    async function swamp() {
        await leaveCamp(); if (inSwamp()) return;
        await toMorytania(); await go(AT.gate, 'the swamp gate', 1); await use(LOC.gate, 'the swamp gate', inSwamp, [/yes|enter/i]);
    }
    async function toCamp() {
        if (grotto()) await use(LOC.exit, 'the way out', () => !grotto());
        if (!camp()) { await swamp(); await go(AT.bridge, 'the bridge', 1); await use(LOC.bridge, 'the bridge', camp); }
        await go(AT.ritual, 'the camp', 0);
    }
    const spirit = () => sdk.getNearbyNpcs().find(n => n.id === NPC.filliman);
    /** He only shows up when somebody tries his grotto's door, and not for long. */
    async function filliman(answers: RegExp[]) {
        await amulet(); await toCamp();
        if (spirit()) return void await talk(NPC.filliman, 'Filliman', answers);
        // Answer at once: he is gone after a minute.
        const open = () => sdk.getState()!.dialog.isOpen;
        for (let i = 0; i < 5 && !open(); i++) { const d = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.door); if (d) await sdk.sendInteractLoc(d.x, d.z, d.id, 1); await sdk.waitForCondition(open, 5_000).catch(() => {}); }
        if (!open()) throw new Error(`Filliman does not show up: ${q.last()}`);
        await h.chat(answers); await q.listen(() => false, answers);
    }
    async function give(id: number, what: string, answers: RegExp[] = [/ok,? thanks/i]) {
        await toCamp();
        for (let i = 0; i < 4 && held(id); i++) {
            if (!spirit()) await filliman([/ok,? thanks/i]);
            const n = spirit(); if (n) await sdk.sendUseItemOnNpc(slot(id)!.slot, n.index);
            await q.listen(() => false, answers);
            if (n && id === ITEM.mirror) return;   // he only looks at it; the journal says whether it worked
        }
        if (held(id)) throw new Error(`he did not take ${what}: ${q.last()}`);
    }
    async function inGrotto(answers: RegExp[] = [/ok,? thanks/i]) {
        if (!grotto()) { await toCamp(); await use(LOC.door, 'the grotto', grotto); }
        await go(AT.altar, 'the grotto altar'); const a = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.altar);
        if (!a) throw new Error(`no altar at ${h.pos()}`);
        await sdk.sendInteractLoc(a.x, a.z, a.id, 1); await q.listen(() => false, answers); await sdk.waitForTicks(15); await q.listen(() => false, answers);
    }
    /** Makes the logs around him bloom, and picks until he holds `n` mushrooms. They wither after 15 seconds. */
    async function pick(n: number, item: number, op: number) {
        const prayer = () => sdk.getSkill('Prayer')!.level;   // the sickle takes up to 6 points a go
        if (item === ITEM.blessed && prayer() < 6 && !sdk.findInventoryItem(POTION)) { await leaveCamp(); await kit(); }
        await swamp(); await mory.mushrooms(n, item, op);
    }
    async function fill() {
        await pick(3, ITEM.blessed, 3);
        await sdk.sendUseItem((slot(ITEM.pouch) ?? slot(ITEM.emptyPouch))!.slot, 1); await sdk.waitForTicks(3); await h.chat();
        if (!held(ITEM.pouch)) throw new Error(`the pouch is still empty: ${q.last()}`);
    }

    await q.follow<Step>(async () => readJournal(page = await q.journal(JOURNAL)), {
        start: async () => { await kit(); await makeSickle(); await amulet(); await drezel([/anything else interesting/i, /what is it, I may be able/i, /I'll go and look for him/i, /Yes, I'm sure/i]); },
        // The menu comes back after every question, so ask only once (a click can land on the same page twice).
        meet: () => { let asked = 0; return filliman([{ test: (t: string) => /wearing an amulet/i.test(t) && asked++ < 2 } as RegExp, /ok,? thanks/i]); },
        mirror: async () => {
            await amulet(); await toCamp();
            if (!held(ITEM.mirror)) { if (!sdk.getGroundItems().some(g => g.id === ITEM.mirror)) await q.pickUp(ITEM.bowl, AT.bowl, 'the washing bowl', 1); await q.pickUp(ITEM.mirror, AT.bowl, 'the mirror', 1); }
            await give(ITEM.mirror, 'the mirror');
        },
        journal: async () => { await toCamp(); if (!held(ITEM.journal)) await use(LOC.tree, 'the grotto tree', () => held(ITEM.journal), [], undefined, 2); await give(ITEM.journal, 'his journal', [/How can I help/i, /ok,? thanks/i]); },
        help: () => filliman([/How can I help/i, /ok,? thanks/i]),
        bless: () => drezel(),
        fungus: async () => { if (!held(ITEM.bloom)) await filliman([/another bloom/i, /ok,? thanks/i]); await pick(1, ITEM.bloom, 1); },
        stones: async () => {
            await toCamp();
            if (!/absorbed into the nature stone/i.test(page)) await use(LOC.nature, 'the nature stone', () => !held(ITEM.fungus), [], ITEM.fungus);
            if (!/absorbed into the spirit stone/i.test(page)) {
                if (!held(ITEM.bloom) && !held(ITEM.used)) await filliman([/another bloom/i, /ok,? thanks/i]);
                const spell = held(ITEM.used) ? ITEM.used : ITEM.bloom; await use(LOC.spirit, 'the spirit stone', () => !held(spell), [], spell);
            }
            if (!spirit()) await filliman([/ok,? thanks/i]);   // the door pulls him off the faith stone, so call the druid first and then go and stand on it
            await filliman([/solved the puzzle/i, /ok,? thanks/i]); await sdk.waitForTicks(6);
        },
        grotto: () => inGrotto([/ok,? thanks/i]),
        sickle: async () => { if (!held(ITEM.sickle)) { await leaveCamp(); await makeSickle(); } await inGrotto([/ok,? thanks/i]); },
        harvest: () => pick(3, ITEM.blessed, 3),
        pouch: fill,
        ghasts: async () => {
            const xp = () => sdk.getSkill('Prayer')?.experience ?? 0;
            await swamp();
            for (let i = 0, had = xp(), dead = 0; i < 200 && dead < 3 && !/all three Ghasts/i.test(q.last()); i++) {
                if (xp() > had) { had = xp(); dead++; console.log(`ghast ${dead}, hp ${me().hp}`); }
                const seen = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
                await q.eat(); const g = seen(NPC.ghast), shy = seen(NPC.hidden);
                if (g) { if (!me().combat?.inCombat) await bot.attack(g); }
                else if (!held(ITEM.pouch)) await fill();
                else if (shy && shy.distance < 10) await sdk.sendUseItemOnNpc(slot(ITEM.pouch)!.slot, shy.index);
                else await go(i % 2 ? AT.logs : { x: 3429, z: 3344 }, 'the ghasts', 4);
                await sdk.waitForTicks(4);
            }
        },
        finish: async () => { await amulet(); await inGrotto(); await sdk.waitForTicks(10); await q.listen(() => false); },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
