import { runScript } from '../../sdk/runner';
import { inDesert } from '../shared/lib';
import { questing } from '../shared/quest';

// The Tourist Trap, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/tourist_trap.ts
// The guards jail anyone with a weapon or armour on inside the camp, and anyone in slave clothes at its gate. Jailed? Teleport out and start over from the pass.
const JOURNAL = 7379;
const ITEM = { feather: 314, shark: 385, air: 556, earth: 557, law: 563, coins: 995, sword: 1305, skin: 1823, shirt: 1833, robe: 1835, boots: 1837, metalKey: 1839, barrel: 1841, ana: 1842, slaveShirt: 1844, slaveRobe: 1845, slaveBoots: 1846, dart: 1849, plans: 1850, pineapple: 1851, chestKey: 1852, tip: 1853, pass: 1854, bronze: 2349, hammer: 2347 };
const SLAVE = [ITEM.slaveShirt, ITEM.slaveRobe, ITEM.slaveBoots], DESERT = [ITEM.shirt, ITEM.robe, ITEM.boots];
const NPC = { ana: 822, slave: 825, caveGuard: 829, captain: 830, siad: 831, shabim: 832, tentGuard: 834, irena: 835, driver: 841 };
const LOC = { winch: 2667, lift: 2668, anvil: 2672, campGate: 2674, mineIn: 2675, chest: 2677, books: 2678, fullBarrel: 2680, emptyBarrel: 2681, cart: 2682, mineCart: 2684, mineOut: 2690, caveIn: 2699, caveOut: 2699, tent: 2700, pass: /^shantay pass$/i, up: 1747, down: 1746 };
const AT = {
    draynor: { x: 3092, z: 3245 }, shantay: { x: 3304, z: 3121 }, irena: { x: 3303, z: 3112 }, captain: { x: 3270, z: 3030 }, gateOut: { x: 3272, z: 3028 }, gateIn: { x: 3274, z: 3028 }, slave: { x: 3302, z: 3031 }, mineDoor: { x: 3301, z: 3029 },
    shabim: { x: 3171, z: 3026 }, tent: { x: 3169, z: 3039 }, ladder: { x: 3290, z: 3035 }, siad: { x: 3290, z: 3032 }, books: { x: 3285, z: 3032 }, chest: { x: 3292, z: 3032 }, winch: { x: 3280, z: 3016 }, cart: { x: 3287, z: 3022 },
    caveIn: { x: 3279, z: 9415 }, mineExit: { x: 3278, z: 9417 }, loading: { x: 3302, z: 9417 }, lift: { x: 3293, z: 9423 }, caveOut: { x: 3284, z: 9415 }, ana: { x: 3302, z: 9465 }, farCart: { x: 3319, z: 9430 },
};

export type Step = 'start' | 'captain' | 'enter' | 'slave' | 'mine' | 'guard' | 'shabim' | 'plans' | 'showPlans' | 'tip' | 'dart' | 'pineapple' | 'smuggle' | 'reward';
/** Finished lines stay, struck out, so the furthest open line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/should talk to Irena/i, 'reward'], [/get Ana \(and her barrel\) out|way of getting Ana out|sure Ana is down here/i, 'smuggle'], [/Now I have a pineapple|misplaced it/i, 'pineapple'], [/made a prototype dart/i, 'shabim'], [/prototype dart tip/i, 'dart'], [/if I make him a/i, 'tip'],
        [/stolen the plans/i, 'showPlans'], [/if I can steal the/i, 'plans'], [/get the mine guard a/i, 'shabim'], [/head deeper into the mine and/i, 'guard'], [/head into the mine and/i, 'mine'], [/need to trade my|try to undo the locks|look around this desert/i, 'slave'], [/find a way inside/i, 'enter'],
        [/be around here somewhere|head into the desert/i, 'captain'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, slot, go, use, talk, tele } = q;
    const here = () => ({ x: me().worldX, z: me().worldZ }), worn = (id: number) => sdk.getEquipment().some(e => e.id === id), count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const under = () => me().worldZ > 9000, desert = () => !under() && inDesert(here()), jailed = () => !under() && me().worldX >= 3284 && me().worldX <= 3287 && me().worldZ >= 3031 && me().worldZ <= 3037 && me().level === 0;
    const camp = () => !under() && me().worldX >= 3274 && me().worldX < 3310 && me().worldZ > 3010 && me().worldZ < 3042;
    /** Under the camp: the entrance, the loading room behind the guards, and the far mine behind the cart. */
    const room = () => !under() ? '' : me().worldX >= 3283 && me().worldX < 3310 && me().worldZ < 9427 ? 'loading' : me().worldX < 3283 ? 'entrance' : 'far';

    async function wear(ids: number[]) {
        for (const id of ids) if (!worn(id) && held(id)) { await bot.equipItem(slot(id)!); await sdk.waitForTicks(1); }
        const off = ids.filter(id => !worn(id)); if (off.length) throw new Error(`could not put on ${off}`);
    }
    async function undress() { for (const e of sdk.getEquipment()) if (![...DESERT].includes(e.id)) await bot.unequipItem(e); }
    async function kit() {
        if (me().worldZ < 9000 && !near(AT.draynor, 60)) await tele('lumbridge').catch(() => {});
        await q.go(AT.draynor, 'the bank', 3); await q.strip(); await bot.closeBank();
        await q.pack(AT.draynor, [[ITEM.coins, 5000], [ITEM.law, 6], [ITEM.air, 18], [ITEM.earth, 6], [ITEM.sword, 1], [ITEM.hammer, 1], [ITEM.shark, 6]], [ITEM.metalKey, ITEM.plans, ITEM.chestKey, ITEM.tip, ITEM.dart, ITEM.pineapple, ...SLAVE]);
    }
    /** Al Kharid's side of the pass, with water, clothes and a ticket. */
    async function supply() {
        if (!held(ITEM.coins) || !held(ITEM.law)) await kit();
        await go(AT.shantay, 'Shantay'); const n = (id: number, want: number, re: RegExp) => q.buy(id, want, AT.shantay, /^shantay$/i, re);
        await n(ITEM.skin, 5, /^waterskin\(4\)$/i); await n(ITEM.pass, 1, /^shantay pass$/i); await n(ITEM.bronze, 2, /^bronze bar$/i); await n(ITEM.feather, 40, /^feather$/i);
        if (!SLAVE.every(id => held(id) || worn(id))) { for (const [id, re] of [[ITEM.shirt, /^desert shirt$/i], [ITEM.robe, /^desert robe$/i], [ITEM.boots, /^desert boots$/i]] as const) if (!worn(id)) await n(id, 1, re); await wear(DESERT); }
    }
    async function pass(into: boolean) {
        await go(into ? AT.shantay : { x: 3304, z: 3114 }, 'the pass');
        for (let i = 0; i < 5 && desert() !== into; i++) {
            const gate = (await sdk.scanNearbyLocs(8)).filter(l => LOC.pass.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
            if (gate) await bot.interactLoc(gate, /^(go|walk|pass)-?\s?through$/i);
            await q.listen(() => desert() === into, [/^yes/i]);
        }
        if (desert() !== into) throw new Error(`stuck: the pass at ${h.pos()}: ${q.last()}`);
    }
    /** Out of the jail, the mine or the camp, to the sand outside its gate; from anywhere else through the pass. */
    async function sand() {
        if (jailed()) { console.log('jailed: teleporting out'); await tele('lumbridge'); }
        if (under()) { if (room() !== 'entrance') await use(LOC.caveOut, 'the cave back', () => room() === 'entrance'); await go(AT.mineExit, 'the mine door', 2); await use(LOC.mineOut, 'the mine door', () => !under()); }
        if (camp()) {
            if (me().level === 1) await use(LOC.down, 'the ladder down', () => me().level === 0);
            await undress(); await go(AT.gateIn, 'the camp gate', 1); await use(LOC.campGate, 'the camp gate', () => !camp());
            if (jailed()) return void await sand();
        }
        if (!desert()) { await supply(); await pass(true); }
    }
    async function inCamp() {
        if (jailed()) await sand();
        if (under()) { if (room() !== 'entrance') await use(LOC.caveOut, 'the cave back', () => room() === 'entrance'); await go(AT.mineExit, 'the mine door', 2); await use(LOC.mineOut, 'the mine door', () => !under()); }
        if (camp()) return;
        await sand(); if (!held(ITEM.metalKey)) await captain();
        await undress(); await go(AT.gateOut, 'the camp gate', 1); await use(LOC.campGate, 'the camp gate', camp);
        if (jailed()) throw new Error(`jailed at the gate: ${q.last()}`);
    }
    async function inMine() {
        if (under()) return;
        await inCamp(); if (me().level === 1) await use(LOC.down, 'the ladder down', () => me().level === 0);
        await wear(SLAVE); await go(AT.mineDoor, 'the mine door', 2); await use(LOC.mineIn, 'the mine door', under);
    }
    async function captain() {
        await sand(); await go(AT.captain, 'the captain', 4); if (!worn(ITEM.sword)) await bot.equipItem(slot(ITEM.sword)!);
        // Said the right way, he draws his own sword.
        if (!me().combat?.inCombat) await talk(NPC.captain, 'the captain', [/wow! a real captain/i, /love to work for a tough guy/i, /can't i do something for a strong/i, /sorry sir, i don't think/i, /funny captain who can't fight/i]);
        await q.fight(NPC.captain, 'the captain', () => held(ITEM.metalKey)); await undress();
    }
    async function shabim(answers: RegExp[]) { await sand(); await go(AT.shabim, 'Al Shabim', 3); await talk(NPC.shabim, 'Al Shabim', answers); await q.listen(() => false, answers); }
    async function anvil() {
        await sand(); await go(AT.tent, 'the tent', 2);
        await use(LOC.tent, 'the tent', () => me().worldZ >= 3046);
        for (let i = 0; i < 4 && !held(ITEM.tip) && held(ITEM.bronze); i++) await use(LOC.anvil, 'the anvil', () => held(ITEM.tip) || !held(ITEM.bronze), [/yes, i'd like to try/i], ITEM.bronze).catch(e => console.log(String(e)));
        await sdk.waitForCondition(() => held(ITEM.tip), 20_000).catch(() => {}); await q.listen(() => false);
    }
    const getOut = async () => { if (!under() && near(AT.tent, 12) && me().worldZ >= 3046) await use(LOC.tent, 'the way out of the tent', () => me().worldZ < 3046); };
    /** Ana into a barrel, by cart to the loading room, up the lift, onto the other cart and off to the pass. If something is lost on the way, she is back in the far mine. */
    /** By the winch: only one of the two full barrels is hers. */
    async function upstairs() {
        await go({ x: 3278, z: 3018 }, 'the barrels', 1);
        for (let i = 0; i < 2 && !held(ITEM.ana); i++) for (const l of (await sdk.scanNearbyLocs(3)).filter(l => l.id === LOC.fullBarrel)) if (!held(ITEM.ana)) { await sdk.sendInteractLoc(l.x, l.z, l.id, 2); await q.listen(() => held(ITEM.ana)); }
    }
    async function smuggle() {
        if (!held(ITEM.ana) && camp()) await upstairs();   // a run that broke off may have left her there
        if (!held(ITEM.ana)) {
            await inMine();
            if (room() === 'entrance') { await go(AT.caveIn, 'the cave', 1); await use(LOC.caveIn, 'the cave', () => room() === 'loading'); }
            if (room() === 'loading') {
                await go(AT.loading, 'the loading room', 1);
                if (!held(ITEM.barrel)) await use(LOC.emptyBarrel, 'an empty barrel', () => held(ITEM.barrel) || held(ITEM.ana), [/yeah, cool/i], undefined, 2);
                if (!held(ITEM.ana)) await use(LOC.mineCart, 'the mine cart', () => room() === 'far', [/yes, of course/i], undefined, 2);
            }
            if (!held(ITEM.ana)) {
                await go(AT.ana, 'Ana', 3);
                for (let i = 0; i < 6 && !held(ITEM.ana); i++) { const a = sdk.getNearbyNpcs().find(n => n.id === NPC.ana), b = slot(ITEM.barrel); if (!b) throw new Error('no barrel for Ana'); if (a) await sdk.sendUseItemOnNpc(b.slot, a.index); await q.listen(() => held(ITEM.ana)); }
                if (!held(ITEM.ana)) throw new Error(`Ana is not in the barrel: ${q.last()}`);
            }
        }
        if (room() === 'far') {
            await go(AT.farCart, 'the far cart', 1); await use(LOC.mineCart, 'Ana on the cart', () => !held(ITEM.ana), [], ITEM.ana); await sdk.waitForTicks(6);
            await use(LOC.mineCart, 'the cart back', () => room() === 'loading', [/yes, of course/i], undefined, 2);
            await go(AT.loading, 'the loading room', 1); await use(LOC.emptyBarrel, "Ana's barrel", () => held(ITEM.ana), [], undefined, 2);
        }
        if (room() === 'loading') {
            await go(AT.lift, 'the lift', 1); await use(LOC.lift, 'the lift', () => !held(ITEM.ana), [/yes please/i, /very gregarious/i], ITEM.ana); await q.listen(() => false);
            await go(AT.caveOut, 'the cave back', 1); await use(LOC.caveOut, 'the cave back', () => room() === 'entrance');
        }
        if (under()) { await go(AT.mineExit, 'the mine door', 2); await use(LOC.mineOut, 'the mine door', () => !under()); }
        if (camp()) {
            if (!held(ITEM.ana)) {
                await go(AT.winch, 'the winch', 1); await use(LOC.winch, 'the winch', () => /barrel (coming|filled)|OUT OF HERE/i.test(q.last()), [], undefined, 2).catch(() => {}); await sdk.waitForTicks(5); await q.listen(() => false);
                await upstairs();
            }
            await go(AT.cart, 'the cart', 1); await use(LOC.cart, 'Ana on the cart', () => !held(ITEM.ana), [], ITEM.ana);
            await talk(NPC.driver, 'the driver', [/nice cart/i, /one wagon wheel/i, /one good turn/i, /shot perhaps/i, /in for a penny/i, /it's like this/i, /prison riot/i, /can't leave me here/i]); await q.listen(() => false);
            await use(LOC.cart, 'the cart out', () => !camp(), [/yes, i'll get on/i], undefined, 2); await q.listen(() => false);
        }
        if (!held(ITEM.ana)) throw new Error(`lost Ana at ${h.pos()}: ${q.last()}`);
        await reward();
    }
    async function reward() { await sand(); await go(AT.irena, 'Irena', 3); await talk(NPC.irena, 'Irena', [/agility/i]); await q.listen(() => false, [/agility/i]); }

    await q.follow<Step>(async () => { await getOut(); return readJournal(await q.journal(JOURNAL)); }, {
        start: async () => { await sand(); await go(AT.irena, 'Irena', 3); await talk(NPC.irena, 'Irena', [/what's the matter/i, /reward if i get her back/i, /i'll get your daughter back/i]); await q.listen(() => false); },
        captain, enter: inCamp,
        slave: async () => { await inCamp(); if (!SLAVE.every(id => held(id) || worn(id)) && !DESERT.every(worn)) throw new Error('no desert clothes to trade'); await go(AT.slave, 'the slave', 2); const a = [/i've just arrived/i, /that sounds interesting/i, /what's that then/i, /try to undo them for you/i, /funny you should say/i, /give it a go|another go/i, /yes, i'll trade/i]; await talk(NPC.slave, 'the slave', a); await q.listen(() => false, a); },
        mine: inMine,
        guard: async () => { await inMine(); await go(AT.caveIn, 'the cave guard', 1); await talk(NPC.caveGuard, 'the cave guard', [/mine in a different area/i, /you're quite right sir/i, /understand each other/i]); },
        shabim: () => shabim([/looking for a pineapple/i, /yes, i'm interested/i]),
        plans: async () => {
            await inCamp(); if (!held(ITEM.chestKey)) throw new Error('no key to the chest');
            if (me().level === 0) { await undress(); await go(AT.ladder, "the captain's ladder", 1); await use(LOC.up, 'the ladder up', () => me().level === 1); }
            await go(AT.books, 'the bookcase', 1); await use(LOC.books, 'the bookcase', () => sdk.getState()!.dialog.isOpen, [], undefined, 2); await q.listen(() => false);
            await go(AT.siad, 'Captain Siad', 2); await talk(NPC.siad, 'Captain Siad', [/wanted to have a chat/i, /a lot of books/i, /interested in sailing/i, /cut of your jib/i]);
            await go(AT.chest, 'the chest', 1); await use(LOC.chest, 'the chest', () => held(ITEM.plans), [/wanted to have a chat/i, /a lot of books/i, /interested in sailing/i, /cut of your jib/i], ITEM.chestKey);
        },
        showPlans: () => shabim([/very interested/i, /kind of curious/i]),
        tip: anvil,
        dart: async () => { for (let i = 0; i < 4 && !held(ITEM.dart) && count(ITEM.feather) >= 10; i++) { await sdk.sendUseItemOnItem(slot(ITEM.feather)!.slot, slot(ITEM.tip)!.slot); await q.listen(() => held(ITEM.dart)); await sdk.waitForTicks(4); } },
        pineapple: async () => { if (!held(ITEM.pineapple)) await shabim([/looking for a pineapple/i]); await inMine(); await go(AT.caveIn, 'the cave guard', 1); await talk(NPC.caveGuard, 'the cave guard'); await q.listen(() => false); },
        smuggle, reward,
    });
}, { timeout: 90 * 60_000 });

if (import.meta.main) await main();
