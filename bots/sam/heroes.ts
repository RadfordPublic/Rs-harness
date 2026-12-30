import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';

// Heroes' Quest. It takes one from each gang: the Black Arm one talks their way into Scarface Pete's mansion, passes a side-door key out and lures Grip to
// the window; the Phoenix one shoots Grip through it; then the Black Arm one opens the treasure room and hands over a candlestick. Only Phoenix goes on to the end.
//   . bots/shared/busy.sh; export STEP=go
//   ROLE=phoenix MATE=samfish bun --env-file=bots/sam/bot.env bots/sam/heroes.ts
//   (SOLO=1 stops him where he needs the other one)
//   ROLE=arm     MATE=sam     bun --env-file=bots/samfish/bot.env bots/sam/heroes.ts
// Phoenix needs Mining 50, Ranged, the dusty key, a bow (861) with mithril arrows and a clean harralander in the bank.
const JOURNAL = 7363, ROLE = process.env.ROLE ?? 'phoenix', MATE = process.env.MATE ?? 'samfish';
const ITEM = { harralander: 255, harrVial: 97, vial: 227, rod: 307, bait: 313, shark: 385, fire: 554, water: 555, air: 556, law: 563, arrow: 888, bow: 861, coins: 995, body: 1125, legs: 1077, helm: 1165, pick: 1275, candlestick: 1577, armband: 1579, gloves: 1580, slime: 1581, oil: 1582, feather: 1583, papers: 1584, oilyRod: 1585, miscKey: 1586, gripKeys: 1588, dusty: 1590, rawEel: 2148, eel: 2149 };
const GEAR = [1163, 1725, 1305, 1127, 1079], BLACK = [ITEM.helm, ITEM.body, ITEM.legs];
const NPC = { firebird: 139, gerrant: 558, katrine: 642, straven: 644, garv: 788, trobert: 790, grip: 792, alfonse: 793, charlie: 794, queen: 795, achietties: 796, lavaSpot: 800 };
const LOC = { ladderDown: 1754, ladderUp: 1755, iceDown: 1759, slide: 2634, treasure: 2621, side: 2622, grubor: 2626, garv: 2627, kitchen: 2628, panel: 2629, chest: 2632, chestOpen: 2633, cabinet: 2635, cabinetOpen: 2636 };
const AT = {
    seers: { x: 2726, z: 3491 }, varrock: { x: 3185, z: 3436 }, draynor: { x: 3092, z: 3245 }, edgeville: { x: 3094, z: 3493 }, falador: { x: 2946, z: 3369 }, achietties: { x: 2904, z: 3509 }, slide: { x: 2837, z: 3517 }, queen: { x: 2866, z: 9953 }, gerrant: { x: 3014, z: 3225 },
    monk: { x: 3046, z: 3236 }, firebird: { x: 2847, z: 3384 }, guildStairs: { x: 3188, z: 3358 }, taverley: { x: 2884, z: 3398 }, lava: { x: 2889, z: 9768 }, range: { x: 2817, z: 3442 }, gang: { x: 3243, z: 3382 }, straven: { x: 3247, z: 9780 }, katrine: { x: 3186, z: 3386 },
    alfonse: { x: 2793, z: 3187 }, kitchenDoor: { x: 2788, z: 3189 }, charlie: { x: 2789, z: 3191 }, panel: { x: 2787, z: 3190 }, garden: { x: 2786, z: 3190 }, side: { x: 2781, z: 3196 }, window: { x: 2780, z: 3198 }, meet: { x: 2773, z: 3184 },
    garvDoor: { x: 2774, z: 3187 }, inside: { x: 2774, z: 3189 }, cabinet: { x: 2776, z: 3197 }, treasure: { x: 2763, z: 3197 }, chest: { x: 2765, z: 3198 }, gruborDoor: { x: 2810, z: 3170 }, trobert: { x: 2806, z: 3173 }, valaine: { x: 3191, z: 3360 }, horvik: { x: 3229, z: 3437 },
};
/** Down to the Ice Queen: these ladders one after another, first below, then up, and so on. */
const MAZE = [[2848, 3513], [2824, 9907], [2827, 3510], [2857, 9917], [2859, 3519]].map(([x, z]) => ({ x: x!, z: z! }));

export type Step = 'start' | 'gloves' | 'slime' | 'feather' | 'oil' | 'fish' | 'cook' | 'straven' | 'alfonse' | 'charlie' | 'pair' | 'armband' | 'finish' | 'katrine' | 'grubor' | 'trobert' | 'garv' | 'grip' | 'help' | 'share';
/** The page has three parts: the feather, the eel and the armband. The last one tells the gangs apart. */
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/.test(text)) return 'done';
    if (/I can start this quest/i.test(text)) return 'start';
    const last = ([
        [/After rewarding the player/i, 'share'], [/can move around the hideout/i, 'help'], [/present myself to Grip/i, 'grip'], [/disguise myself as/i, 'garv'], [/speak to other gang members/i, 'trobert'], [/say the password she gave me/i, 'grubor'], [/leader of the Black Arm Gang/i, 'katrine'],
    ] as [RegExp, Step][]).find(([line]) => line.test(text));
    if (last) return last[1];
    if (!/feather - I now have one/i.test(text)) { if (!/obtained ice gloves/i.test(text)) return 'gloves'; if (/speak to a fishing expert/i.test(text)) return 'slime'; return 'feather'; }
    if (!/lava eel - I now have one/i.test(text)) return /I need to cook it/i.test(text) ? 'cook' : /with my oily fishing rod/i.test(text) ? 'fish' : /can make an oily fishing rod/i.test(text) ? 'oil' : 'slime';
    if (/armband - I now have one/i.test(text)) return 'finish';
    const armband = ([[/As soon as they have given me/i, 'armband'], [/Maybe another player/i, 'pair'], [/speak to Charlie/i, 'charlie'], [/He told me that I can get one/i, 'alfonse'], [/worked with the Phoenix Gang/i, 'straven']] as [RegExp, Step][]).find(([line]) => line.test(text));
    if (!armband) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return armband[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, slot, go, use, talk, tele } = q;
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0), worn = (id: number) => sdk.getEquipment().some(e => e.id === id);
    const under = () => me().worldZ > 6000, mate = new RegExp(`^${MATE}$`, 'i'), box = (x: number, z: number, X: number, Z: number) => !under() && me().worldX >= x && me().worldX <= X && me().worldZ >= z && me().worldZ <= Z;
    const RUNES: [number, number][] = [[ITEM.law, 6], [ITEM.air, 26], [ITEM.fire, 2], [ITEM.water, 2]];
    async function wear(ids: number[]) { for (const id of ids) if (!worn(id) && held(id)) { await bot.equipItem(slot(id)!); await sdk.waitForTicks(1); } const off = ids.filter(id => !worn(id)); if (off.length) throw new Error(`could not put on ${off}`); }
    const seen = (id: number) => sdk.getNearbyNpcs().find(n => n.id === id && n.hp !== 0);

    async function runes() { if ([ITEM.law, ITEM.water, ITEM.fire, ITEM.air].some(id => !held(id))) await q.pack(me().worldZ > 3400 ? AT.edgeville : AT.draynor, RUNES); }
    async function atSeers() { if (!near(AT.seers, 60)) { await runes(); await tele('camelot'); } await go(AT.seers, 'the bank', 3); }
    const brimhaven = () => box(2735, 3140, 2835, 3245);
    async function toBrimhaven() { if (brimhaven()) return; if (!near(DOCKS.ardougne, 60)) await tele('camelot'); await go(DOCKS.ardougne, 'the ship to Brimhaven', 3); await sail(bot, sdk, DOCKS.ardougne); }

    // ---- the mansion, from both sides
    const kitchen = () => box(2787, 3190, 2792, 3195), garden = () => box(2780, 3190, 2786, 3196), nook = () => box(2780, 3197, 2783, 3199), mansion = () => box(2759, 3188, 2779, 3200), treasury = () => box(2764, 3195, 2768, 3200) && me().worldZ >= 3196;
    async function outside() {
        if (nook()) await use(LOC.side, 'the side door', garden);
        if (garden()) { await go(AT.garden, 'the secret panel', 0); await use(LOC.panel, 'the secret panel', kitchen); }
        if (kitchen()) { await go({ x: 2788, z: 3190 }, 'the kitchen door', 0); await use(LOC.kitchen, 'the kitchen door', () => me().worldZ <= 3189); }
        if (treasury()) await use(LOC.treasure, 'the treasure room door', () => me().worldX <= 2763);
        if (mansion()) { await go({ x: 2774, z: 3188 }, "Garv's door", 1); await use(LOC.garv, "Garv's door", () => me().worldZ <= 3187); }
    }
    async function give(id: number, name: RegExp) {
        await outside(); await go(AT.meet, 'the meeting place', 2); const had = count(id);
        for (let i = 0; i < 90 && count(id) === had; i++) {
            const t = await bot.trade(MATE, { give: [{ item: name, amount: 1 }], requestTimeout: 15_000, timeout: 60_000, retryOnBusy: true });
            if (!t.success) { if (i % 5 === 0) console.log('trade:', t.message); await sdk.waitForTicks(8); }
        }
        if (count(id) === had) throw new Error(`${MATE} never took item ${id}`);
        console.log(`gave ${MATE} item ${id}`);
    }
    async function receive(id: number) {
        if (held(id)) return;
        await outside(); await go(AT.meet, 'the meeting place', 2); await bot.serveTrades({ from: mate, maxTrades: 1, timeout: 25 * 60_000 });
        if (!held(id)) throw new Error(`${MATE} did not bring item ${id}`);
        console.log(`got item ${id} from ${MATE}`);
    }

    async function straven() {
        if (!under() || me().worldX < 3200) { if (!near(AT.gang, 100)) await tele('varrock'); await go(AT.gang, "the gang's ladder", 0); await use(LOC.ladderDown, "the gang's ladder", under); }
        await go(AT.straven, 'Straven', 1); await talk(NPC.straven, 'Straven'); await q.listen(() => false);
    }
    async function intoKitchen() { if (kitchen()) return; await outside(); await go(AT.kitchenDoor, 'the kitchen door', 0); await use(LOC.kitchen, 'the kitchen door', kitchen); }
    async function mansionIn() { if (mansion()) return; await toBrimhaven(); await go(AT.garvDoor, "Garv's door", 0); await use(LOC.garv, "Garv's door", mansion); }
    let given = false, over = false;

    await q.follow<Step>(async () => over ? 'done' : readJournal(await q.journal(JOURNAL)), {
        start: async () => { if (!near(AT.achietties, 80)) { await runes(); await tele('falador'); } await go(AT.achietties, 'Achietties', 3); const a = [/i'm a hero/i, /start looking for all those/i]; await talk(NPC.achietties, 'Achietties', a); await q.listen(() => false, a); },
        gloves: async () => {
            await atSeers(); await q.strip(); await bot.closeBank(); await q.dress(GEAR); await q.pack(AT.seers, [...RUNES, [ITEM.pick, 1], [ITEM.shark, 16]]);
            await go(AT.slide, 'the rock slide', 0); await use(LOC.slide, 'the rock slide', () => me().worldX >= 2839, [], undefined, 2);
            for (const l of MAZE) { const down = !under(); await q.eat(70); await go(l, 'the next ladder', 1); await use(down ? LOC.iceDown : LOC.ladderUp, 'the ladder', () => under() === down); }
            await go(AT.queen, 'the Ice Queen', 4); const on = () => sdk.getGroundItems().some(g => g.id === ITEM.gloves);
            await q.fight(NPC.queen, 'the Ice Queen', on); const g = sdk.getGroundItems().find(g => g.id === ITEM.gloves)!; await q.pickUp(ITEM.gloves, { x: g.x, z: g.z }, 'the ice gloves', 1);
            await tele('falador');
        },
        slime: async () => {
            await kitSouth(); await go(AT.gerrant, 'Gerrant', 3);
            await talk(NPC.gerrant, 'Gerrant', [/how to catch a lava eel/i]); await q.listen(() => false);
            await q.buy(ITEM.rod, 1, AT.gerrant, /^gerrant$/i, /^fishing rod$/i); await q.buy(ITEM.bait, 50, AT.gerrant, /^gerrant$/i, /^fishing bait$/i);
        },
        feather: async () => {
            const entrana = () => box(2800, 3325, 2880, 3400);
            if (!entrana()) {
                await kitSouth(); await go(AT.monk, "Entrana's monks", 3); await h.talk(/^monk of entrana$/i, [/ready to go/i]);
                await sdk.waitForCondition(() => me().worldX < 2900, 30_000).catch(() => {}); await sdk.waitForTicks(3);
                if (me().worldX >= 2900) throw new Error(`not on Entrana: ${q.last()}`);
                for (let i = 0; i < 3 && me().level > 0; i++) { const plank = (await sdk.scanNearbyLocs(8)).find(l => /gangplank/i.test(l.name) && l.optionsWithIndex.length); if (plank) await bot.interactLoc(plank, 1); await sdk.waitForCondition(() => me().level === 0, 8_000).catch(() => {}); }
            }
            await wear([ITEM.gloves]); await go(AT.firebird, 'the firebird', 3); const down = () => sdk.getGroundItems().find(g => g.id === ITEM.feather);
            await q.fight(NPC.firebird, 'the firebird', () => !!down()); const f = down()!; await q.pickUp(ITEM.feather, { x: f.x, z: f.z }, 'the feather', 1);
            await tele('camelot');
        },
        oil: async () => {
            await atSeers(); await q.pack(AT.seers, [...RUNES, [ITEM.harralander, 1], [ITEM.vial, 1], [ITEM.rod, 1]], [ITEM.slime, ITEM.oil]);
            if (!held(ITEM.oil)) { await q.mix(ITEM.harralander, ITEM.vial, ITEM.harrVial); await q.mix(ITEM.slime, ITEM.harrVial, ITEM.oil); }
            await q.mix(ITEM.oil, ITEM.rod, ITEM.oilyRod);
        },
        fish: async () => {
            await atSeers(); await q.dress(GEAR); await q.pack(AT.seers, [...RUNES, [ITEM.dusty, 1], [ITEM.oilyRod, 1], [ITEM.bait, 40], [ITEM.shark, 14]]);
            await tele('falador'); await go(AT.taverley, 'the Taverley dungeon', 0); await use(LOC.iceDown, 'the ladder', under);
            if (!(await h.dustyGate(true))) throw new Error('stuck at the dusty key gate');
            await go(AT.lava, 'the lava', 2);
            for (let i = 0; i < 120 && count(ITEM.rawEel) < 3; i++) { await q.eat(); const s = seen(NPC.lavaSpot); if (s && (i % 5 === 0 || sdk.getState()!.player.animId === -1)) await sdk.sendInteractNpc(s.index, 1); await sdk.waitForTicks(4); }
            if (!held(ITEM.rawEel)) throw new Error(`no lava eel: ${q.last()}`);
            await tele('camelot');
        },
        cook: async () => {
            if (!held(ITEM.rawEel)) { await atSeers(); await q.pack(AT.seers, [...RUNES, [ITEM.rawEel, 1]], [ITEM.rawEel]); }
            if (!near(AT.range, 120)) await tele('camelot');
            await go(AT.range, 'the range', 2);
            const range = (await sdk.scanNearbyLocs(5)).find(l => /^range$/i.test(l.name)); if (!range) throw new Error('no range');
            for (let i = 0; i < 5 && !held(ITEM.eel) && held(ITEM.rawEel); i++) { await sdk.sendUseItemOnLoc(slot(ITEM.rawEel)!.slot, range.x, range.z, range.id); await sdk.waitForTicks(6); await h.chat(); }
            if (!held(ITEM.eel)) throw new Error(`no cooked eel: ${q.last()}`);
        },
        straven: () => straven(),
        alfonse: async () => { await atSeers(); await phoenixKit(); await toBrimhaven(); await go(AT.alfonse, 'Alfonse', 3); await talk(NPC.alfonse, 'Alfonse', [/gherkins/i]); await q.listen(() => false); },
        charlie: async () => { await toBrimhaven(); await intoKitchen(); await go(AT.charlie, 'Charlie', 2); const a = [/looking for a gherkin/i, /steal Scarface/i]; await talk(NPC.charlie, 'Charlie', a); await q.listen(() => false, a); },
        pair: async () => {
            if (process.env.SOLO) { over = true; return; }
            if (!held(ITEM.bow) && !worn(ITEM.bow)) { await atSeers(); await phoenixKit(); }
            await toBrimhaven(); await wear([ITEM.bow, ITEM.arrow]); await receive(ITEM.miscKey);
            await intoKitchen(); await go(AT.panel, 'the secret panel', 0); await use(LOC.panel, 'the secret panel', garden);
            await go(AT.side, 'the side door', 0); await use(LOC.side, 'the side door', nook, [], ITEM.miscKey); await go(AT.window, 'the window', 0);
            // Grip only comes to the window while the other one is at his drinks.
            for (let i = 0, shot = false; i < 400; i++) {
                const g = seen(NPC.grip); if (!g && shot) return void console.log('Grip is down');
                if (g && g.z >= 3197 && g.x >= 2774) { shot = true; await sdk.sendInteractNpc(g.index, 2); }
                await sdk.waitForTicks(3);
            }
            throw new Error(`Grip never came to the window: ${q.last()}`);
        },
        armband: async () => { await receive(ITEM.candlestick); await straven(); },
        finish: async () => {
            const all = [ITEM.feather, ITEM.eel, ITEM.armband];
            if (!all.every(held)) { if (under()) await tele('varrock'); await atSeers(); await q.pack(AT.seers, [...RUNES, ...all.map(id => [id, 1] as [number, number])]); }
            if (!near(AT.achietties, 80)) await tele('falador');
            await go(AT.achietties, 'Achietties', 3); await talk(NPC.achietties, 'Achietties'); await q.listen(() => false);
        },

        katrine: async () => {
            if (!near(AT.varrock, 80)) { await runes(); await tele('varrock'); }
            await q.pack(AT.varrock, [...RUNES, [ITEM.coins, 30_000], [ITEM.shark, 6]], BLACK);
            await q.buy(ITEM.body, 1, AT.horvik, /^horvik/i, /^black platebody$/i);
            for (const [id, re] of [[ITEM.helm, /^black full helm$/i], [ITEM.legs, /^black platelegs$/i]] as const) if (!held(id) && !worn(id)) {
                if (me().level === 0) { await go(AT.guildStairs, "the Champions' Guild", 0); await h.climb('up'); }   // they only climb from their north end
                if (!(await bot.openShop(/^valaine$/i)).success) throw new Error("Valaine's shop won't open"); await bot.buyFromShop(re, 1); await bot.closeShop();
                if (!held(id)) throw new Error(`no ${re} at Valaine's: ${q.last()}`);
            }
            if (me().level === 1) await h.climb('down');
            await go(AT.katrine, 'Katrine', 3); await talk(NPC.katrine, 'Katrine', [/rank of master thief/i]); await q.listen(() => false);
        },
        grubor: async () => { await toBrimhaven(); await go(AT.gruborDoor, 'the hideout', 0); await use(LOC.grubor, 'the hideout door', () => me().worldX >= 2811, [/four leaved clover/i]); },
        trobert: async () => {
            await toBrimhaven(); if (!box(2804, 3168, 2815, 3176) || me().worldX < 2811 && me().worldZ < 3172) { await go(AT.gruborDoor, 'the hideout', 0); await use(LOC.grubor, 'the hideout door', () => me().worldX >= 2811); }
            await go(AT.trobert, 'Trobert', 2); await talk(NPC.trobert, 'Trobert', [/help me get Scarface/i, /I volunteer/i]); await q.listen(() => false, [/I volunteer/i]);
        },
        garv: async () => {
            if (box(2804, 3168, 2815, 3176) && me().worldX >= 2805) { await go({ x: 2811, z: 3170 }, 'the way out', 0); await use(LOC.grubor, 'the way out', () => me().worldX <= 2810); }
            if (!held(ITEM.papers)) throw new Error('the papers are gone: ask Trobert for more');
            await wear(BLACK); await mansionIn();
        },
        grip: async () => { await mansionIn(); await go(AT.inside, 'Grip', 4); const a = [/what do my duties involve/i, /anything i can do now/i]; await talk(NPC.grip, 'Grip', a); await q.listen(() => false, a); },
        help: async () => {
            await mansionIn();
            if (!given) {
                if (!held(ITEM.miscKey)) { await go(AT.inside, 'Grip', 4); const a = [/what do my duties involve/i, /anything i can do now/i]; await talk(NPC.grip, 'Grip', a); await q.listen(() => false, a); }
                await give(ITEM.miscKey, /^miscellaneous key$/i); given = true; await mansionIn();
            }
            const keys = () => sdk.getGroundItems().find(g => g.id === ITEM.gripKeys), ready = () => sdk.getNearbyPlayers().some(p => mate.test(p.name) && p.x >= 2780 && p.z >= 3197);
            for (let i = 0; i < 200 && !held(ITEM.gripKeys); i++) {
                const k = keys();
                if (k) await bot.pickupItem(k);
                else if (!ready()) { await sdk.waitForTicks(8); }
                else {
                    await go(AT.cabinet, "Grip's drinks", 1); const c = (await sdk.scanNearbyLocs(3)).find(l => l.id === LOC.cabinet || l.id === LOC.cabinetOpen);
                    if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1); await q.listen(() => !!keys(), [/quick look/i]);
                }
                await sdk.waitForTicks(2);
            }
            if (!held(ITEM.gripKeys)) throw new Error('no keys off Grip');
            await go(AT.treasure, 'the treasure room', 0); await use(LOC.treasure, 'the treasure room', () => me().worldX >= 2764, [], ITEM.gripKeys);
            for (let i = 0; i < 5 && !held(ITEM.candlestick); i++) { const c = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.chest || l.id === LOC.chestOpen); if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1); await sdk.waitForTicks(4); await h.chat(); }
            if (!held(ITEM.candlestick)) throw new Error(`no candlesticks: ${q.last()}`);
        },
        share: async () => { if (count(ITEM.candlestick) > 1) await give(ITEM.candlestick, /candlestick$/i); over = true; },
    });

    async function phoenixKit() { await q.strip(); await bot.closeBank(); await q.pack(AT.seers, [...RUNES, [ITEM.coins, 500], [ITEM.bow, 1], [ITEM.arrow, 200], [ITEM.shark, 6]], [ITEM.miscKey, ITEM.candlestick]); }
    /** For Port Sarim and Entrana, where nobody lands with a weapon or armour. */
    async function kitSouth() {
        if (held(ITEM.gloves) && held(ITEM.coins) && !sdk.getEquipment().length) return;
        if (!near(AT.draynor, 60)) await tele('falador');
        await go(AT.draynor, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.pack(AT.draynor, [...RUNES, [ITEM.coins, 1000], [ITEM.gloves, 1], [ITEM.shark, 6]]);
    }
}, { timeout: 110 * 60_000 });

if (import.meta.main) await main();
