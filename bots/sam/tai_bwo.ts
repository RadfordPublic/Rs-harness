import { runScript } from '../../sdk/runner';
import { karamja } from '../shared/karamja';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';
import { toadflax } from './agility_arena';

// Tai Bwo Wannai Trio, start to finish (after Jungle Potion). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/tai_bwo.ts
const JOURNAL = 1740, SHARK = 385;
const ID = { coins: 995, shrimp: 317, law: 563, air: 556, pestle: 233, net: 303, tinder: 590, logs: 1511, spear: 1245, bow: 861, arrow: 884, dagger: 1205, water: 227, toad: 2150, legs: 2152, herb: 2998, unfinished: 3002, agility: 3034, seaweed: 401, rum: 431, banana: 1963, ticket: 2996,
    bones: 3125, burnt: 3127, pasted: 3128, marinated: 3130, karambwan: 3142, poorly: 3146, fry: 3150, poison: 3153, paste: 3155, vessel: 3157, loaded: 3159, manual: 3161, sliced: 3162, slicedRum: 3164, corpse: 3166, skin: 3167, sandwich: 3168, poisoned: 3174 };
const NPC = { timfraku: 1162, tiadeche: 1163, tinsay: 1165, tamayu: 1167, lubufu: 1171, shoal: 1174, karambwan: 1178, monkey: 132, jogre: 113 }, FIRE = 2732;
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    toads: [0, 2757, 3478, 2407, 3405], bank: [0, 2407, 3405, 2655, 3283], rum: [0, 2771, 3170, 2925, 3145], timfraku: [0, 2771, 3170, 2780, 3086], lubufu: [0, 2780, 3086, 2771, 3170], shoal: [0, 2771, 3170, 2797, 3011], arena: [0, 2771, 3170, 2809, 3191],
    tamayu: [0, 2771, 3170, 2843, 3042], monkey: [0, 2843, 3042, 2833, 3030], seaweed: [0, 2843, 3042, 2762, 3001], tiadeche: [0, 2911, 3049, 2912, 3117], jogre: [0, 2911, 3049, 2918, 3054], tinsay: [0, 2791, 2979, 2765, 2976],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'lubufu' | 'tiadeche' | 'tamayu' | 'tinsay' | 'manual' | 'deliver' | 'finish';
export function readJournal(text: string): Step | 'done' {
    if (/QUEST COMPLETE/i.test(text)) return 'done';
    if (/To start this quest/i.test(text)) return 'start';
    if (/I must speak with Timfraku|unspeakable things to Jogre/i.test(text)) return 'finish';
    if (!/three sons of Timfraku/i.test(text)) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    if (!/I have accepted Lubufu/i.test(text)) return 'lubufu';
    if (!/successfully caught a Karambwan/i.test(text)) return 'tiadeche';
    if (!/slain the Shaikahan!/i.test(text)) return 'tamayu';
    if (!/given him a burnt Jogre bones/i.test(text)) return 'tinsay';
    return /retrieved crafting instructions/i.test(text) ? 'deliver' : 'manual';
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, slot, h } = q, { east, onIsle, river, rocks, isle } = karamja(sdk, q);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0), spot = (p: Place) => ({ x: WALKS[p][3], z: WALKS[p][4] });
    const read = () => q.journal(JOURNAL), onKaramja = () => me().worldZ > 9000 || me().worldZ < 3240 && me().worldX > 2740 && me().worldX < 2965;
    async function to(p: Place, d = 3) {
        if (p === 'tinsay') { if (east()) await river(false); await isle(spot(p), p, d); return; }
        if (onIsle()) await rocks(false);
        const over = p === 'tiadeche' || p === 'jogre';
        if (me().worldZ < 3130 && east() !== over || over && !east()) await river(over);
        await q.go(spot(p), p, d);
    }
    const npc = (id: number) => sdk.getNearbyNpcs().filter(n => n.id === id && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
    /** Shows someone a thing and hears them out. */
    async function show(id: number, who: number, name: string, answers: RegExp[] = []) {
        const n = npc(who); if (!n || !held(id)) throw new Error(`cannot show item ${id} to ${name} at ${h.pos()}`);
        const had = count(id); await q.useOn(slot(id)!.slot, n);
        await sdk.waitForCondition(s => s.dialog.isOpen || count(id) < had, 10_000).catch(() => {});
        for (let quiet = 0; quiet < 3; quiet++) { if (sdk.getState()!.dialog.isOpen) { console.log(`${name}: ${(await h.chat(answers)).slice(-160)}`); quiet = -1; } await sdk.waitForTicks(4); }   // they stop to look at it, then talk on
    }
    /** They fall silent in the middle of a talk, longer than q.talk waits. */
    async function talk(id: number, who: string, answers: RegExp[] = []) { await q.talk(id, who, answers); await q.listen(() => false, answers); }
    async function cross() {
        if (onKaramja()) return;
        if (count(ID.legs) + count(ID.toad) < 2 && count(ID.agility) < 2) {
            if (!q.near({ x: 2726, z: 3491 }, 60)) await q.tele('camelot');
            for (let i = 0; i < 20 && count(ID.toad) < 2; i++) { await q.go(spot('toads'), 'swamp toads', 5); const g = sdk.getGroundItems().find(g => g.id === ID.toad); if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8); }
        }
        await q.go(spot('bank'), 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(spot('bank'), [[ID.law, 4], [ID.air, 60], [ID.coins, 3000], [ID.pestle, 1], [ID.net, 1], [ID.tinder, 1], [ID.logs, 2], [ID.spear, 1], [ID.bow, 1], [ID.arrow, 100], [ID.dagger, 1], [ID.water, 2], [SHARK, 2]],
            [...[ID.toad, ID.legs, ID.herb, ID.unfinished, ID.agility].map(id => [id, 2] as [number, number]), [ID.ticket, 6], [ID.fry, 1], ID.karambwan, ID.poorly, ID.poison, ID.poisoned, ID.vessel, ID.loaded, ID.seaweed, ID.rum, ID.slicedRum, ID.corpse, ID.skin, ID.sandwich, ID.bones, ID.burnt, ID.pasted, ID.marinated, ID.manual]);
        await q.go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne);
    }
    async function fry(n: number) {
        if (count(ID.fry) >= n) return;
        await to('shoal', 4);
        for (let i = 0; i < 80 && count(ID.fry) < n; i++) { for (const x of sdk.getInventory().filter(x => x.id === ID.shrimp)) { await sdk.sendDropItem(x.slot); await sdk.waitForTicks(1); }   // it nets those too
            const had = count(ID.fry), s = npc(NPC.shoal); if (s) await sdk.sendInteractNpc(s.index, 1); await sdk.waitForCondition(() => count(ID.fry) > had, 9_000).catch(() => {}); }
        if (count(ID.fry) < n) throw new Error(`only ${count(ID.fry)} karambwanji: ${q.last()}`);
        console.log(`${count(ID.fry)} karambwanji`);
    }
    async function vessel() {
        if (held(ID.vessel) || held(ID.loaded)) return;
        await to('lubufu'); await talk(NPC.lubufu, 'Lubufu', [/lost my karambwan vessel/i, /shark ate it/i]);
        if (!held(ID.vessel)) throw new Error('Lubufu gave no vessel');
    }
    async function load() { await vessel(); await fry(1); if (!held(ID.loaded)) await q.mix(ID.fry, ID.vessel, ID.loaded); }
    /** Cooks one thing over a fire of his own. */
    async function roast(id: number, made: number) {
        if (held(made)) return;
        if (!(await sdk.scanNearbyLocs(6)).some(l => l.id === FIRE)) { if (!held(ID.logs)) throw new Error('no logs for a fire'); await bot.burnLogs(/^logs$/i); }
        await q.use(FIRE, 'the fire', () => held(made) || !held(id), [/.*/], id);
        if (!held(made)) throw new Error(`cooking ${id} went wrong: ${q.last()}`);
    }
    async function spear() {
        if (held(ID.poisoned)) return;
        if (!held(ID.poison)) {
            if (!held(ID.poorly) && !held(ID.karambwan)) for (let i = 0; i < 40 && !held(ID.karambwan); i++) {   // Tiadeche's own catch got lost
                await load(); await to('lubufu', 5); const s = npc(NPC.karambwan); if (s) await sdk.sendInteractNpc(s.index, 1); await sdk.waitForCondition(() => !held(ID.loaded), 12_000).catch(() => {}); await sdk.waitForTicks(1);
            }
            if (!held(ID.poorly)) await roast(ID.karambwan, ID.poorly);
            await q.mix(ID.pestle, ID.poorly, ID.poison);
        }
        await q.mix(ID.poison, ID.spear, ID.poisoned);
    }
    async function potions() {
        if (count(ID.agility) >= 2) return;
        if (count(ID.unfinished) + count(ID.herb) + count(ID.agility) < 2) { if (me().worldZ < 9000) await to('arena'); await toadflax(sdk, q, 2 - count(ID.unfinished) - count(ID.agility)); }
        while (count(ID.legs) + count(ID.agility) < 2) { if (!held(ID.toad)) throw new Error('no toads'); const had = count(ID.legs); await sdk.sendUseItem(slot(ID.toad)!.slot, 1); await sdk.waitForCondition(() => count(ID.legs) > had, 4_000).catch(() => {}); }
        for (let i = 0; i < 6 && count(ID.agility) < 2; i++) {
            const [a, b] = held(ID.unfinished) ? [ID.unfinished, ID.legs] : [ID.herb, ID.water], had = count(ID.agility) * 9 + count(ID.unfinished);
            await sdk.sendUseItemOnItem(slot(a)!.slot, slot(b)!.slot); await sdk.waitForCondition(() => count(ID.agility) * 9 + count(ID.unfinished) !== had, 6_000).catch(() => {}); await sdk.waitForTicks(1);
        }
        if (count(ID.agility) < 2) throw new Error(`no agility potions: ${q.last()}`);
    }
    /** Monkeys dodge anything but arrows. */
    async function monkey() {
        if (held(ID.corpse) || held(ID.skin) || held(ID.sandwich)) return;
        await to('monkey', 5);
        for (const id of [ID.bow, ID.arrow]) if (held(id)) await bot.equipItem(slot(id)!);
        const down = () => sdk.getGroundItems().find(g => g.id === ID.corpse);
        await q.fight(NPC.monkey, 'a monkey', () => !!down()); await bot.pickupItem(down()!);
        if (!held(ID.corpse)) throw new Error(`no monkey: ${q.last()}`);
    }

    await q.follow<Step>(async () => readJournal(await read()), {
        start: async () => { await cross(); await to('timfraku'); await up(); await talk(NPC.timfraku, 'Timfraku', [/roving adventurer/i, /trufitus sent me/i, /some gold would be nice/i, /^yes$/i]); await down(); },
        lubufu: async () => {
            await cross(); const answers = [/what's a whippersnapper/i, /talk about him/i, /how old are you/i, /I could help collect/i, /could do with the help/i];
            for (let i = 0; i < 6 && !/give Lubufu 20|given Lubufu 20/i.test(await read()); i++) { await to('lubufu'); await talk(NPC.lubufu, 'Lubufu', answers); }
            for (let i = 0; i < 20 && /give Lubufu 20/i.test(await read()); i++) { await fry(Math.min(20, count(ID.fry) + 28 - sdk.getInventory().length));   // they do not stack, and he takes them in batches
                await to('lubufu'); await talk(NPC.lubufu, 'Lubufu', [/what is a karambwan/i, /^yes!$/i]); }
            for (let i = 0; i < 6 && !held(ID.vessel) && !/I have accepted Lubufu/i.test(await read()); i++) { await to('lubufu'); await talk(NPC.lubufu, 'Lubufu', [/what is a karambwan/i, /^yes!$/i]); }
        },
        tiadeche: async () => { await cross(); await load(); await to('tiadeche'); if (!/once he has caught a/i.test(await read())) await talk(NPC.tiadeche, 'Tiadeche'); await show(ID.loaded, NPC.tiadeche, 'Tiadeche', [/^yes$/i]); },
        tamayu: async () => {
            await cross(); await spear(); await potions(); await to('tamayu', 4);
            for (let i = 0; i < 4 && !/difficulty in the hunt/i.test(await read()); i++) { await to('tamayu', 4); await talk(NPC.tamayu, 'Tamayu', [/when will you succeed/i, /^yes$/i]); await sdk.waitForTicks(25); if (sdk.getState()!.dialog.isOpen) await h.chat(); }
            await to('tamayu', 4);
            while (held(ID.agility) && !/increased his agility/i.test(await read())) await show(ID.agility, NPC.tamayu, 'Tamayu');
            if (held(ID.poisoned)) await show(ID.poisoned, NPC.tamayu, 'Tamayu');
            await talk(NPC.tamayu, 'Tamayu', [/next hunt/i]); await sdk.waitForTicks(30); if (sdk.getState()!.dialog.isOpen) await h.chat();
        },
        tinsay: async () => {
            await cross(); const text = await read();
            if (!/burnt Jogre bones marinated/i.test(text)) {
                if (!held(ID.sandwich)) {   // the monkey is skinned by Tamayu, on the way
                    await monkey(); await q.dress(); if (held(ID.corpse)) { await to('tamayu', 4); await show(ID.corpse, NPC.tamayu, 'Tamayu'); }
                    if (!held(ID.seaweed)) { if (east()) await river(false); await q.pickUp(ID.seaweed, spot('seaweed'), 'seaweed', 1); }
                    await q.mix(ID.seaweed, ID.skin, ID.sandwich);
                }
                if (!/sliced banana in Karamja rum/i.test(text) && !held(ID.slicedRum)) {
                    if (!held(ID.rum)) await q.buy(ID.rum, 1, spot('rum'), /^zambo$/i, /karamja/i);
                    await bot.closeShop();
                    if (!held(ID.sliced)) { if (!held(ID.banana)) await q.pickUp(ID.banana, { x: 2907, z: 3146 }, 'a banana', 2); await q.mix(ID.dagger, ID.banana, ID.sliced); }
                    await q.mix(ID.sliced, ID.rum, ID.slicedRum);
                }
                await to('tinsay'); if (!/Tinsay:/.test(text)) await talk(NPC.tinsay, 'Tinsay');
                if (held(ID.slicedRum)) await show(ID.slicedRum, NPC.tinsay, 'Tinsay');
                await show(ID.sandwich, NPC.tinsay, 'Tinsay');
            }
            if (!held(ID.marinated)) {
                if (!held(ID.pasted)) {
                    if (!held(ID.paste)) { await fry(1); await q.mix(ID.pestle, ID.fry, ID.paste); }
                    if (!held(ID.burnt)) {
                        await to('jogre', 6);
                        if (!held(ID.bones)) { const lying = () => sdk.getGroundItems().find(g => g.id === ID.bones); await q.fight(NPC.jogre, 'a jogre', () => !!lying()); await bot.pickupItem(lying()!); }
                        await sdk.sendUseItemOnItem(slot(ID.tinder)!.slot, slot(ID.bones)!.slot);
                        const ash = () => sdk.getGroundItems().find(g => g.id === ID.burnt);
                        await sdk.waitForCondition(() => !!ash(), 90_000).catch(() => {}); if (ash()) await bot.pickupItem(ash()!);
                        if (!held(ID.burnt)) throw new Error(`no burnt bones: ${q.last()}`);
                    }
                    await q.mix(ID.paste, ID.burnt, ID.pasted);
                }
                await roast(ID.pasted, ID.marinated);
            }
            await to('tinsay'); await show(ID.marinated, NPC.tinsay, 'Tinsay');
        },
        manual: async () => { await cross(); await vessel(); await to('tinsay'); await show(held(ID.vessel) ? ID.vessel : ID.loaded, NPC.tinsay, 'Tinsay'); },
        deliver: async () => { await cross(); if (!held(ID.manual)) { await vessel(); await to('tinsay'); await show(ID.vessel, NPC.tinsay, 'Tinsay'); } await to('tiadeche'); await talk(NPC.tiadeche, 'Tiadeche'); },
        finish: async () => { await cross(); await to('timfraku'); await up(); await talk(NPC.timfraku, 'Timfraku', [/some gold please/i]); await sdk.waitForTicks(6); await talk(NPC.timfraku, 'Timfraku', [/some gold please/i]).catch(() => {}); await sdk.waitForTicks(6); if (sdk.getState()!.dialog.isOpen) await h.chat(); await down(); },
    });
    /** Timfraku lives upstairs. */
    async function up() { if (me().level === 0) await h.climb('up'); if (me().level !== 1) throw new Error(`no way up to Timfraku at ${h.pos()}`); }
    async function down() { if (me().level === 1) await h.climb('down'); }
}, { timeout: 180 * 60_000 });
