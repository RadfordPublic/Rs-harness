import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import { runScript } from '../../sdk/runner';
import { Spells } from '../../sdk/spells';
import { helpers, type Pt } from '../shared/lib';

// The Watchtower quest as far as sam's clue 3546 needs it: the relic to the ogre city's guard, the rock cake to the next one, and the jump to the island.
// The quest journal says how far he is, so nothing is saved here and it picks up wherever it stopped.
//   . bots/shared/busy.sh; STEP=next bun --env-file=bots/sam/bot.env bots/sam/watchtower.ts
//   status  read the journal and say what comes next
//   next    do that one thing
//   island  the rehearsal, with the clue and its tools banked: through the city, onto the island and home by teleport
//   home    out of wherever he is, to the bank

export const ID = { wizard: 872, og: 853, grew: 854, toban: 855, gorad: 856, relicGuard: 859, cakeGuard: 860, cakeTrader: 875 };
export const ITEM = { nails: 2384, key: 2378, gold: 2393, tooth: 2377, part1: 2373, part2: 2374, part3: 2375, relic: 2372, cake: 2379, bones: 536, rope: 954 };
export const LOC = { bush: 2799, towerLadder: 2833, rocks: 2299, ladderUp: 2796, cave: 2811, caveLadder: 2812, chest: 2790, gate: 2788, stall: 2793, wall: 2832, jump: 2830, tree: 2326, swing: 2324 };
const JOURNAL = 7349, JOURNAL_PAGE = 8134, COINS = 995;
const p = (x: number, z: number): Pt => ({ x, z });
export const AT = {
    bank: p(2612, 3093), seers: p(2724, 3493), camelot: p(2757, 3478), bush: p(2544, 3133), tower: p(2544, 3112), rocks: p(2548, 3120), og: p(2506, 3116), rope: p(2501, 3087), grew: p(2513, 3084), swing: p(2511, 3091),
    cave: p(2498, 2989), toban: p(2576, 3029), chest: p(2575, 3032), gorad: p(2577, 3022), ropeSpawn: p(2571, 3026), gateOut: p(2509, 3062), gateIn: p(2503, 3062),
    stall: p(2506, 3024), wall: p(2506, 3011), ledge: p(2508, 3011), jump: p(2530, 3025), rock: p(2530, 3026), island: p(2530, 3029), spot: p(2542, 3031),
};
const FOOD = /^shark$/i, POT = /^prayer potion\(\d\)$/i, ANTI = /^antipoison\(\d\)$/i;

// ---- Decisions, without a bot (watchtower.test.ts) ----
export type Journal = { stage: 'none' | 'started' | 'tribes' | 'inside' | 'later'; og: 0 | 1 | 2; grew: 0 | 1 | 2; toban: 0 | 1 | 2; cake: 0 | 1 | 2 };
export function readJournal(text: string): Journal {
    const t = text.replace(/\s+/g, ' '), step = (done: RegExp, asked: RegExp) => done.test(t) ? 2 : asked.test(t) ? 1 : 0;
    const stage = /I can start this quest/i.test(t) ? 'none' : /find evidence|I found some fingernails as evidence\. I should take them to the Watchtower wizard in the Watchtower/i.test(t) ? 'started'
        : /gave the ogre relic to the north west guard/i.test(t) ? 'inside' : /deal with the tribal ogres/i.test(t) ? 'tribes' : 'later';
    return {
        stage, og: step(/returned Og's stolen gold/i, /Og wants me to|I have Og's stolen gold/i), grew: step(/gave it to Grew/i, /Grew wants me|I should give it to Grew/i),
        toban: step(/gave the bones to Toban/i, /Toban wants the|I should give them to Toban/i), cake: step(/gave the north-east guard a rock cake/i, /north-east guard wants/i),
    };
}
export type Step = 'start' | 'bush' | 'nails' | 'og' | 'cave' | 'grew' | 'parts' | 'relic' | 'cake' | 'done' | 'unknown';
export function next(j: Journal, held: (id: number) => boolean): Step {
    if (j.stage === 'later') return 'unknown';
    if (j.stage === 'none') return 'start';
    if (j.stage === 'started') return held(ITEM.nails) ? 'nails' : 'bush';
    if (j.stage === 'inside') return j.cake === 2 ? 'done' : 'cake';
    if (j.og === 0 || j.og === 1 && !held(ITEM.gold) && !held(ITEM.key)) return 'og';   // he hands out the key, and another when it's lost
    if (j.grew === 0) return 'grew';   // Gorad can't be fought before Grew has asked for his tooth
    if (j.og === 1 && !held(ITEM.gold) || j.toban < 2 || j.grew < 2 && !held(ITEM.tooth)) return 'cave';
    if (j.og < 2) return 'og';
    if (j.grew < 2) return 'grew';
    return held(ITEM.relic) ? 'relic' : 'parts';
}
/** Places a walk can't leave: each has its own way out. The pathfinder knows none of them. */
export function where(a: Pt): 'island' | 'ledge' | 'city' | 'grew' | 'toban' | 'out' {
    if (a.x >= 2527 && a.x <= 2545 && a.z >= 3027 && a.z <= 3036) return 'island';
    if (a.z >= 3009 && a.z <= 3027 && a.x <= 2532 && (a.x > 2508 || a.x === 2508 && a.z <= 3013)) return 'ledge';
    if (a.z >= 3010 && a.x >= 2498 && (a.x <= 2503 && a.z <= 3063 || a.x <= 2520 && a.z <= 3054 || a.x <= 2533 && a.z <= 3050)) return 'city';
    if (a.x >= 2505 && a.x <= 2519 && a.z >= 3079 && a.z <= 3092) return 'grew';
    if (a.x >= 2569 && a.x <= 2585 && a.z >= 3021 && a.z <= 3035) return 'toban';
    return 'out';
}

// ---- The city, also for clue.ts ----
type Go = (t: Pt, label: string, d?: number) => Promise<void>;
/** `go` is the caller's own walk, with whatever keeps him alive on the way. */
export function ogreCity(bot: BotActions, sdk: BotSDK, go: Go) {
    const h = helpers(bot, sdk), here = (): Pt => ({ x: sdk.getState()!.player!.worldX, z: sdk.getState()!.player!.worldZ });
    const at = () => where(here()), last = () => h.messages().slice(-2).join(' ');
    /** Clicks something until `ok`, reading any dialogue on the way. `spot`: where it stands, for what the scan doesn't list (it leaves out things on a bridge). */
    async function use(id: number, what: string, ok: () => boolean, answers: RegExp[] = [], spot?: Pt) {
        for (let i = 0; i < 6 && !ok(); i++) {
            const l = (await sdk.scanNearbyLocs(12)).filter(l => l.id === id).sort((a, b) => a.distance - b.distance)[0] ?? spot;
            if (l) await sdk.sendInteractLoc(l.x, l.z, id, 1);
            await sdk.waitForCondition(s => ok() || s.dialog.isOpen, 6_000).catch(() => {});
            await h.chat(answers);
            await sdk.waitForCondition(ok, 3_000).catch(() => {});
        }
        if (!ok()) { await h.scan(what); throw new Error(`stuck: ${what} at ${h.pos()}: ${last()}`); }
        await h.chat();
        await sdk.waitForTicks(1);
    }
    async function enter() {
        if (at() !== 'out') return;
        await go(AT.gateOut, 'the city gate', 2);
        await use(LOC.gate, 'the city gate', () => at() === 'city');
        console.log(`in the city: ${h.pos()}`);
    }
    /** Only once the guards have had the relic and the cake. */
    async function toIsland() {
        await enter();
        if (at() === 'city') { await go(AT.wall, 'the low wall', 0); await use(LOC.wall, 'the low wall', () => at() === 'ledge'); }
        if (at() === 'ledge') { await go(AT.jump, 'the broken bridge', 0); await use(LOC.jump, 'the jump', () => at() === 'island', [/i'll pay it/i], AT.rock); }
        console.log(`on the island: ${h.pos()}`);
    }
    async function teleport() {
        const there = () => { const a = here(); return Math.abs(a.x - AT.camelot.x) <= 15 && Math.abs(a.z - AT.camelot.z) <= 15; };
        for (let i = 0; i < 6 && !there(); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(there, 5_000).catch(() => {}); }
        if (!there()) throw new Error(`the Camelot teleport failed at ${h.pos()}: ${last()}`);
        console.log(`teleported: ${h.pos()}`);
    }
    return { at, use, enter, toIsland, teleport };
}

// ---- The bot ----
const main = () => runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), STEP = process.env.STEP ?? 'status';
    const me = () => sdk.getState()!.player!, here = (): Pt => ({ x: me().worldX, z: me().worldZ });
    const near = (t: Pt, d: number) => me().level === 0 && Math.max(Math.abs(here().x - t.x), Math.abs(here().z - t.z)) <= d;
    const life = me().lifeId, dead = () => me().isDead || me().lifeId !== life;
    const slot = (id: number) => sdk.getInventory().find(i => i.id === id), held = (id: number) => !!slot(id);

    let shield = false, tending: Promise<void> | null = null;
    async function tend() {
        while (tending) await tending.catch(() => {});
        tending = (async () => {
            if (dead()) return;
            if (me().hp <= 60 && h.has(FOOD)) await bot.eatFood(FOOD);
            const drink = async (re: RegExp) => { const pot = sdk.getInventory().find(i => re.test(i.name)), op = pot?.optionsWithIndex.find(o => /drink/i.test(o.text)); if (op) { await sdk.sendUseItem(pot!.slot, op.opIndex); await sdk.waitForTicks(3); } };
            if (shield && sdk.getSkill('Prayer')!.level < 30) await drink(POT);
            if (shield && sdk.getSkill('Prayer')!.level > 0 && !sdk.isPrayerActive('protect_from_melee')) await bot.activatePrayer('protect_from_melee');
        })();
        try { await tending; } finally { tending = null; }
    }
    async function go(t: Pt, label: string, d = 2) {
        const timer = setInterval(() => { if (!tending) void tend().catch(() => {}); }, 800);
        try { for (let i = 0; i < 12 && !near(t, d) && !dead(); i++) await h.walk(t, label, Math.max(0, d - 1)); }
        finally { clearInterval(timer); await tending?.catch(() => {}); }
        if (dead()) throw new Error(`DIED on the way to ${label}`);
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    const city = ogreCity(bot, sdk, go);
    /** Out to where the whole map can be walked again. */
    async function out() {
        const w = city.at();
        if (w === 'grew') { await go(AT.swing, 'the swing back', 0); await city.use(LOC.swing, 'the swing back', () => city.at() === 'out'); }
        else if (w === 'toban') { await go(AT.toban, 'the ladder', 1); await city.use(LOC.caveLadder, 'the ladder', () => city.at() === 'out'); }
        else if (w !== 'out') await city.teleport();
        shield = false;
        if (sdk.isPrayerActive('protect_from_melee')) await bot.deactivateAllPrayers();
        for (let i = 0; i < 4 && me().level > 0; i++) await h.climb('down', /ladder/i);
        if (me().level > 0) throw new Error(`stuck upstairs at ${h.pos()}`);
    }
    async function journal(): Promise<Journal> {
        type Page = { isOpen: boolean; interfaceId: number; debugInfo?: string[] };
        const page = () => sdk.getState()!.interface as Page;
        for (let i = 0; i < 4 && !(page().isOpen && page().interfaceId === JOURNAL_PAGE); i++) { await sdk.sendClickComponent(JOURNAL); await sdk.waitForCondition(() => page().isOpen && page().interfaceId === JOURNAL_PAGE, 3_000).catch(() => {}); }
        await sdk.waitForTicks(1);
        const text = (page().debugInfo ?? []).map(l => l.match(/text="(.*)"$/)?.[1] ?? '').join(' ');
        await bot.closeInterface();
        const j = readJournal(text);
        console.log(`journal: ${JSON.stringify(j)}`);
        if (j.stage === 'later') console.log(text.replace(/\s+/g, ' ').slice(0, 600));
        return j;
    }
    /** Talks until `ok`, a few times over if it takes that; without `ok`, once. */
    async function talk(id: number, who: string, answers: RegExp[], ok?: () => boolean, item?: number) {
        let said = '';
        for (let i = 0; i < 5 && !(ok ? ok() : said); i++) {
            await sdk.waitForCondition(() => sdk.getNearbyNpcs().some(n => n.id === id), 15_000).catch(() => {});
            const n = sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
            if (!n) { await h.scan(`no ${who}`); throw new Error(`${who} is not there`); }
            if (item) await bot.useItemOnNpc(slot(item)!, n); else await bot.talkTo(n);
            await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).catch(() => {});
            said = (await h.chat(answers)).replace(/\s+/g, ' ');
            console.log(`${who}:${said.slice(0, 500)}`);
            await sdk.waitForTicks(1);
        }
        if (!(ok ? ok() : said)) throw new Error(`${who} did not do it: ${h.messages().slice(-2).join(' ')}`);
    }

    // ---- The bank ----
    const QUEST = [ITEM.nails, ITEM.key, ITEM.gold, ITEM.tooth, ITEM.part1, ITEM.part2, ITEM.part3, ITEM.relic, ITEM.cake];
    async function take(re: RegExp, n: number) {
        for (const it of sdk.getBankItems().filter(i => re.test(i.name)).sort((a, b) => b.name.localeCompare(a.name))) if (h.count(re) < n) await bot.withdrawItem(it, Math.min(n - h.count(re), it.count));
        if (h.count(re) < n) throw new Error(`only ${h.count(re)} of ${n} ${re}`);
    }
    async function depositAll() {
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(slot(id)!, -1);
        if (sdk.getInventory().length) throw new Error('could not bank everything');
    }
    async function openBank() {
        let r = await bot.openBank();
        if (!r.success) { await go(here().x > 2660 ? AT.seers : AT.bank, 'the bank', 3); r = await bot.openBank(); }
        if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
    }
    const kitted = () => h.count(FOOD) >= 6 && h.has(POT) && h.count(/^law rune$/i) >= 1 && h.count(/^air rune$/i) >= 5 && h.count(/^coins$/i) >= 20;
    /** The bank nearest to where he is. Quest items left in there come along. */
    async function pack(rope: boolean, bones: boolean) {
        if (kitted() && (!rope || held(ITEM.rope)) && (!bones || held(ITEM.bones))) return;
        await openBank(); await depositAll();
        const dear = sdk.getEquipment().find(e => /dragon|abyssal/i.test(e.name));
        if (dear) throw new Error(`${dear.name} must stay in the bank`);
        await take(/^law rune$/i, 2); await take(/^air rune$/i, 10); await take(/^coins$/i, 100); await take(POT, 2); await take(ANTI, 1); await take(FOOD, 12);
        if (rope) await take(/^rope$/i, 1);
        if (bones) await take(/^dragon bones$/i, 1);
        for (const id of QUEST) { const it = sdk.getBankItems().find(i => i.id === id); if (it) await bot.withdrawItem(it, 1); }
        await bot.closeBank();
        console.log(`packed: ${sdk.getInventory().map(i => i.name + (i.count > 1 ? ` x${i.count}` : '')).join(', ')}`);
    }
    async function home() {
        await out();
        await openBank(); await depositAll(); await bot.closeBank();
    }

    // ---- The quest ----
    /** The guards only let him use the ladder once the quest has begun; before that it's up the wall. */
    async function upTower(begun = true) {
        if (me().level === 2) return;
        if (me().level === 0) {
            await go(begun ? AT.tower : AT.rocks, 'the Watchtower', 1);
            await city.use(begun ? LOC.towerLadder : LOC.rocks, 'the way up the tower', () => me().level === 1);
        }
        await city.use(LOC.ladderUp, 'the second ladder', () => me().level === 2);
    }
    async function goradsTooth() {
        shield = true;
        await go(AT.gorad, 'Gorad', 3);
        const gorad = () => sdk.getNearbyNpcs().find(n => n.id === ID.gorad && n.hp !== 0);
        for (let i = 0, sent = 0; i < 300 && !held(ITEM.tooth); i++) {
            await tend(); if (dead()) throw new Error('DIED to Gorad');
            const n = gorad(), tick = sdk.getState()!.tick;
            if (sdk.getState()!.dialog.isOpen) await h.chat();
            else if (n && (me().combat.targetIndex !== n.index && tick - sent > 3 || tick - sent > 20)) { sent = tick; await sdk.sendInteractNpc(n.index, 2); }
            await sdk.waitForTicks(1);
        }
        await h.chat();
        if (!held(ITEM.tooth)) throw new Error(`no tooth from Gorad: ${h.messages().slice(-3).join(' ')}`);
        console.log(`got the tooth, hp ${me().hp}`);
    }
    async function stealCake() {
        await go(AT.stall, 'the cake stall', 0);
        for (let i = 0; i < 40 && !held(ITEM.cake); i++) {
            const l = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.stall);   // gone for 12 ticks after a theft
            await tend();
            if (l) { await sdk.sendInteractLoc(l.x, l.z, l.id, 1); await sdk.waitForCondition(s => held(ITEM.cake) || s.dialog.isOpen, 3_000).catch(() => {}); await h.chat(); }
            if (!held(ITEM.cake)) await sdk.waitForTicks(4);   // the trader looks over the counter: wait till he wanders off
            if (!near(AT.stall, 1)) await go(AT.stall, 'the cake stall', 0);
        }
        if (!held(ITEM.cake)) throw new Error(`no rock cake: ${h.messages().slice(-3).join(' ')}`);
        console.log(`got the rock cake, hp ${me().hp}`);
    }
    const steps: Partial<Record<Step, (j: Journal) => Promise<void>>> = {
        start: async () => { await upTower(false); await talk(ID.wizard, 'the wizard', [/what's the matter/i, /how come the spell/i, /can i be of help/i]); },
        bush: async () => { await go(AT.bush, 'the bush', 2); await city.use(LOC.bush, 'the bush', () => held(ITEM.nails)); },
        nails: async () => { await upTower(); await talk(ID.wizard, 'the wizard', [/what do you suggest/i, /so what do i do/i]); },
        og: async () => { const get = held(ITEM.gold) ? ITEM.part1 : ITEM.key; await go(AT.og, 'Og', 4); await talk(ID.og, 'Og', [/seek entrance/i, /lost the key/i], () => held(get)); },
        cave: async j => {
            if (city.at() !== 'toban') { await go(AT.cave, "Toban's cave", 1); await city.use(LOC.cave, "Toban's cave", () => city.at() === 'toban'); }
            shield = true;
            if (j.og === 1 && !held(ITEM.gold)) { await go(AT.chest, "Toban's chest", 0); await city.use(LOC.chest, "Toban's chest", () => held(ITEM.gold)); }
            if (j.toban < 2) { await go(AT.toban, 'Toban', 3); await talk(ID.toban, 'Toban', [/seek entrance/i, /could do something/i], () => held(ITEM.part3)); }
            if (j.grew < 2 && !held(ITEM.rope)) {   // each swing to Grew costs one
                await go(AT.ropeSpawn, 'the rope', 1);
                await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === ITEM.rope), 90_000).catch(() => {});
                const g = sdk.getGroundItems().find(g => g.id === ITEM.rope);
                if (g) await bot.pickupItem(g);
                if (!held(ITEM.rope)) throw new Error('no rope in the cave');
            }
            if (j.grew < 2 && !held(ITEM.tooth)) await goradsTooth();
        },
        grew: async () => {
            if (city.at() !== 'grew') {
                await go(AT.rope, "the tree by Grew's island", 0);
                const tree = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.tree);
                if (!tree) throw new Error('no tree for the rope');
                await sdk.sendUseItemOnLoc(slot(ITEM.rope)!.slot, tree.x, tree.z, tree.id);
                await sdk.waitForCondition(() => city.at() === 'grew', 10_000).catch(() => {});
                if (city.at() !== 'grew') throw new Error(`the rope swing failed at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
                await sdk.waitForTicks(2);
            }
            shield = true;
            await go(AT.grew, 'Grew', 3);
            await talk(ID.grew, 'Grew', [/don't eat me/i], held(ITEM.tooth) ? () => held(ITEM.part2) : undefined);
        },
        parts: async () => {
            await upTower();
            for (const id of [ITEM.part1, ITEM.part2, ITEM.part3]) if (held(id)) await talk(ID.wizard, 'the wizard', [], () => !held(id), id);
            if (!held(ITEM.relic)) await talk(ID.wizard, 'the wizard', [/lost the relic/i, /lost something/i], () => held(ITEM.relic));
        },
        relic: async () => {
            for (let i = 0; i < 3 && city.at() === 'out'; i++) {   // the first time he throws him down the hill
                await go(AT.gateOut, 'the city gate', 2);
                const n = sdk.getNearbyNpcs().find(n => n.id === ID.relicGuard);
                if (!n) throw new Error('no guard at the gate');
                await bot.talkTo(n); await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).catch(() => {});
                console.log(`the guard:${(await h.chat()).replace(/\s+/g, ' ').slice(0, 300)}`);
                await sdk.waitForTicks(3);
                console.log(`now ${h.pos()}`);
            }
            if (city.at() !== 'city') throw new Error(`the guard did not take the relic: ${h.pos()}`);
        },
        cake: async () => {
            await city.enter(); shield = true;
            if (!held(ITEM.cake)) await stealCake();
            await go(AT.wall, 'the low wall', 2);
            await talk(ID.cakeGuard, 'the guard at the wall', [/friend to ogres/i], () => !held(ITEM.cake));
        },
    };
    /** The clue and its tools stay in the bank; he looks at the spot and comes home. */
    async function island() {
        await pack(false, false);
        const clue = sdk.getInventory().find(i => /clue scroll|casket|sextant|^spade$/i.test(i.name));
        if (clue) throw new Error(`${clue.name} must stay in the bank for a rehearsal`);
        shield = true;
        await city.toIsland();
        await go(AT.spot, 'the spot', 1);
        await h.scan('the spot');
        console.log(`there: hp ${me().hp}, food ${h.count(FOOD)}, prayer ${sdk.getSkill('Prayer')!.level}`);
        await home();
        console.log(`done: there and back, hp ${me().hp}`);
    }

    await bot.closeInterface();
    const holding = () => sdk.getInventory().map(i => i.name + (i.count > 1 ? ` x${i.count}` : '')).join(', ') || 'nothing';
    const j = STEP === 'home' ? null : await journal(), step = j && next(j, held);
    console.log(`next: ${step} | ${h.pos()} (${city.at()}) hp ${me().hp} | holding ${holding()}`);
    try {
        if (STEP === 'home') await home();
        else if (STEP === 'island') { if (step !== 'done') throw new Error(`the way there is not open yet: ${step}`); await island(); }
        else if (STEP === 'next') {
            const run = steps[step!];
            if (!run) throw new Error(`nothing to do: ${step}`);
            if (step !== 'cake' && city.at() !== step && city.at() !== (step === 'cave' ? 'toban' : '') && me().level === 0) await out();
            if (city.at() === 'out' && me().level === 0) await pack(step === 'grew', j!.stage !== 'inside' && j!.toban < 2);
            await run(j!);
            const after = next(await journal(), held);
            console.log(`${after === step ? 'failed: still' : `done: ${step}, next:`} ${after} | hp ${me().hp} | holding ${holding()}`);
        } else if (STEP !== 'status') throw new Error(`no step ${STEP}`);
    } finally {
        // Whatever happened, not left among the ogres.
        if (!dead() && STEP !== 'status') await out().catch(e => console.log(`STILL THERE: ${(e as Error).message}`));
        console.log(`now at ${h.pos()} hp ${me().hp}`);
    }
}, { timeout: 25 * 60_000 });

if (import.meta.main) await main();
