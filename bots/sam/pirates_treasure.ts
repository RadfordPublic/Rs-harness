import { runScript } from '../../sdk/runner';
import { DOCKS, sail } from '../shared/ship';
import { questing } from '../shared/quest';

// Pirate's Treasure, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/pirates_treasure.ts
const JOURNAL = 7341;
const ITEM = { rum: 431, key: 432, note: 433, spade: 952, apron: 1005, banana: 1963, shark: 385, coins: 995, law: 563, fire: 554, water: 555, air: 556 };
const NPC = { frank: 375, luthas: 379, wydin: 557, gardener: 1217 };
const LOC = { door: 2069, wydinCrate: 2071, crate: 2072, trees: [2073, 2074, 2075, 2076, 2077], chest: 2079 };
const AT = {
    ardougne: { x: 2655, z: 3283 }, draynor: { x: 3093, z: 3243 }, frank: { x: 3053, z: 3249 }, luthas: { x: 2939, z: 3153 }, crate: { x: 2943, z: 3150 }, trees: { x: 2911, z: 3160 }, zambo: { x: 2926, z: 3144 },
    thessalia: { x: 3205, z: 3417 }, wydin: { x: 3014, z: 3205 }, wydinDoor: { x: 3012, z: 3204 }, wydinCrate: { x: 3010, z: 3207 }, inn: { x: 3219, z: 3396 }, dig: { x: 2999, z: 3383 },
};

export type Step = 'start' | 'job' | 'rum' | 'bananas' | 'ship' | 'store' | 'search' | 'frank' | 'chest' | 'dig';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/I can start this quest/i, 'start'], [/The note reads/i, 'dig'], [/I have given the rum to Redbeard Frank/i, 'chest'], [/I should take it to Redbeard Frank/i, 'frank'],
        [/I now have access to the back room/i, 'search'], [/has been shipped to Wydin's store/i, 'store'], [/crate and filled it with bananas/i, 'ship'], [/I should fill it with bananas/i, 'bananas'],
        [/rum in the next crate|rum to hide in the next crate/i, 'rum'], [/find a way to get the rum off|go to Karamja and buy some rum|I will need to smuggle some more/i, 'job'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 500)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, go, use, talk } = q;
    const onKaramja = () => me().worldX < 2965 && me().worldZ < 3200;
    async function karamja() {
        if (onKaramja()) return;
        await go(DOCKS.sarim, 'the ship', 3); await sail(bot, sdk, DOCKS.sarim);
    }
    async function mainland() {
        if (!onKaramja()) return;
        await go(DOCKS.musa, 'the ship', 3); await sail(bot, sdk, DOCKS.musa);
    }
    const luthas = async (answers: RegExp[]) => { await karamja(); await go(AT.luthas, 'Luthas'); await talk(NPC.luthas, 'Luthas', answers); };
    const frank = async (answers: RegExp[]) => { await go(AT.frank, 'Redbeard Frank'); await talk(NPC.frank, 'Redbeard Frank', answers); };
    const wearing = (id: number) => sdk.getEquipment().some(e => e.id === id);
    const kit = () => q.pack(me().worldX < 2850 ? AT.ardougne : AT.draynor, [[ITEM.coins, 500], [ITEM.spade, 1], [ITEM.law, 4], [ITEM.fire, 2], [ITEM.water, 2], [ITEM.air, 12], [ITEM.shark, 6]], [ITEM.apron]);

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            await kit();
            if (!held(ITEM.apron)) { await q.tele('varrock'); await q.buy(ITEM.apron, 1, AT.thessalia, /thessalia/i, /white apron/i); }
            await q.tele('falador');
            await frank([/I'm in search of treasure/i, /Ok,? I will bring you some rum/i]);
        },
        job: () => luthas([/offer me employment/i]),
        rum: async () => {
            await karamja();
            await q.buy(ITEM.rum, 1, AT.zambo, /zambo/i, /karamjan? rum/i);
            await go(AT.crate, 'the crate', 2); await use(LOC.crate, 'the crate', () => !held(ITEM.rum), [], ITEM.rum);
        },
        bananas: async () => {
            await karamja();
            const bananas = () => sdk.getInventory().filter(i => i.id === ITEM.banana).length;
            for (let i = 0; i < 40 && bananas() < 10; i++) {
                const tree = (await sdk.scanNearbyLocs(12)).filter(l => LOC.trees.includes(l.id)).sort((a, b) => a.distance - b.distance)[0], n = bananas();
                if (!tree) { await go(AT.trees, 'the banana trees', 2); continue; }
                await sdk.sendInteractLoc(tree.x, tree.z, tree.id, 1);
                await sdk.waitForCondition(() => bananas() > n, 6_000).catch(() => {});
            }
            await go(AT.crate, 'the crate', 2);
            for (let n = bananas(); n > 0 && !/already full/i.test(q.last()); n = bananas()) await use(LOC.crate, 'the crate', () => bananas() < n || /already full/i.test(q.last()), [], ITEM.banana);
        },
        ship: () => luthas([/Thank you, I'll be on my way/i]),
        store: async () => {
            await mainland();
            if (!held(ITEM.apron) && !wearing(ITEM.apron)) throw new Error('no white apron for the job at Wydin\'s');
            await go(AT.wydin, 'Wydin'); await talk(NPC.wydin, 'Wydin', [/Can I get a job here/i]);
        },
        search: async () => {
            await mainland();
            if (!wearing(ITEM.apron)) await bot.equipItem(q.slot(ITEM.apron)!);
            if (me().worldX >= 3012) { await go(AT.wydinDoor, 'the back room door', 1); await use(LOC.door, 'the back room door', () => me().worldX < 3012); }
            await go(AT.wydinCrate, 'the banana crate', 1); await use(LOC.wydinCrate, 'the banana crate', () => held(ITEM.rum), [/^No$/i]);
        },
        frank: async () => {
            if (me().worldX < 3012 && me().worldZ < 3212 && me().worldX > 3005) { await go({ x: 3011, z: 3204 }, 'the back room door', 1); await use(LOC.door, 'the back room door', () => me().worldX >= 3012); }
            await frank([/Ok thanks, I'll go and get it/i]);
        },
        chest: async () => {
            if (!held(ITEM.note)) {
                if (!held(ITEM.key)) await frank([/Ok thanks/i]);
                if (me().level === 0) { if (held(ITEM.fire) && held(ITEM.law)) await q.tele('varrock'); await go({ x: 3226, z: 3396 }, 'the Blue Moon Inn', 3); }
                for (let i = 0; i < 3 && me().level === 0; i++) await q.h.climb('up', /stair|ladder/i);
                await go(AT.inn, 'the chest', 2); await use(LOC.chest, 'the chest', () => held(ITEM.note), [], ITEM.key);
            }
            await sdk.sendUseItem(q.slot(ITEM.note)!.slot); await sdk.waitForTicks(2); await bot.closeInterface();
        },
        dig: async () => {
            for (let i = 0; i < 3 && me().level > 0; i++) await q.h.climb('down', /stair|ladder/i);
            if (me().worldX > 3060 && held(ITEM.water) && held(ITEM.law)) await q.tele('falador');
            await go(AT.dig, 'the X in the park', 1);
            const gardener = () => sdk.getNearbyNpcs().some(n => n.id === NPC.gardener && n.hp !== 0 && Math.max(Math.abs(n.x - AT.dig.x), Math.abs(n.z - AT.dig.z)) <= 12);
            if (gardener()) await q.fight(NPC.gardener, 'the gardener', () => !gardener());   // he won't have his flowers dug up
            await go(AT.dig, 'the X in the park', 1);
            await sdk.sendUseItem(q.slot(ITEM.spade)!.slot);
            await sdk.waitForTicks(10);
        },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
