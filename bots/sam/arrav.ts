import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Shield of Arrav takes two players, one in each gang, each finding half the shield. Run both at once; either can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go
//   ROLE=phoenix  MATE=samfish bun --env-file=bots/sam/bot.env bots/sam/arrav.ts
//   ROLE=blackarm MATE=sam     bun --env-file=bots/samfish/bot.env bots/sam/arrav.ts
const JOURNAL = 7345, ROLE = process.env.ROLE ?? 'phoenix', MATE = process.env.MATE ?? 'samfish';
const ITEM = { shark: 385, book: 757, key: 759, report: 761, half1: 763, half2: 765, crossbow: 767, certificate: 769, coins: 995, fire: 554, air: 556, law: 563 };
const NPC = { baraek: 547, tramp: 641, katrine: 642, master: 643, straven: 644, jonny: 645, curator: 646, reldo: 647, roald: 648 };
const LOC = { ladderDown: 1754, ladderUp: 1747, ladderTop: 1746, stairs: 1722, stairsTop: 1723, gangDoor: 2397, storeDoor: 2398, armDoor: 2399, cupboard: 2400, cupboardOpen: 2401, bookcase: 2402, chest: 2403, chestOpen: 2404, hqUp: 2405 };
const AT = {
    seers: { x: 2725, z: 3491 },    catherby: { x: 2809, z: 3440 },
    bank: { x: 3185, z: 3436 }, reldo: { x: 3210, z: 3494 }, baraek: { x: 3217, z: 3434 }, tramp: { x: 3209, z: 3392 }, katrine: { x: 3186, z: 3386 }, ladder: { x: 3243, z: 3382 }, straven: { x: 3247, z: 9780 }, chest: { x: 3236, z: 9762 }, jonny: { x: 3223, z: 3396 },
    store: { x: 3251, z: 3386 }, bows: { x: 3245, z: 3384 }, cupboard: { x: 3188, z: 3386 }, curator: { x: 3255, z: 3446 }, roald: { x: 3222, z: 3475 },
};
export type Step = 'start' | 'read' | 'reldo' | 'baraek' | 'straven' | 'jonny' | 'katrine' | 'crossbows' | 'shield';
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [   // latest first: the older lines stay on the page
        [/QUEST COMPLETE/, 'done'], [/allowed me to join the/i, 'shield'],
        [/offered to let me join the gang in return for stealing/i, 'crossbows'], [/speak to (their leader, )?Katrine/i, 'katrine'],
        [/offered to let me join the Gang in return for killing/i, 'jonny'], [/I should find them and join/i, 'straven'], [/I should speak to him next/i, 'baraek'],
        [/I should ask Reldo/i, 'reldo'], [/quest hidden in one of the books/i, 'read'], [/I can start this quest/i, 'start'],
    ];
    const step = steps.find(([re]) => re.test(text))?.[1];
    if (!step) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return step;
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, held, go, use, talk } = q;
    const many = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const under = () => me().worldZ > 6000, mate = new RegExp(`^${MATE}$`, 'i');
    async function outside() {   // from any of the hideouts back to the street
        if (under()) {
            if (me().worldZ <= 9779) { await go({ x: 3247, z: 9779 }, 'the gang door', 1); await use(LOC.gangDoor, 'the gang door', () => me().worldZ >= 9780); }
            await go({ x: 3244, z: 9782 }, 'the way up', 2); await use(LOC.hqUp, 'the way up', () => !under());
        }
        if (me().level === 1 && me().worldX > 3230) await use(LOC.ladderTop, 'the ladder', () => me().level === 0);
        if (me().level === 1 && me().worldX < 3200) await use(LOC.stairsTop, 'the stairs', () => me().level === 0);
        if (me().worldX > 3240 && me().worldZ <= 3385 && sdk.getNearbyLocs().some(l => l.id === LOC.storeDoor && l.distance < 4)) await use(LOC.storeDoor, 'the store door', () => me().worldZ >= 3386);
        if (me().worldX < 3196 && me().worldX > 3180 && me().worldZ >= 3388 && me().worldZ < 3398) { await go({ x: 3185, z: 3388 }, 'the hideout door', 0); await use(LOC.armDoor, 'the hideout door', () => me().worldZ <= 3387); }
    }
    async function to(t: { x: number; z: number }, what: string, d = 3) { await outside(); await go(t, what, d); }
    async function give(id: number, name: RegExp) {
        await to(AT.bank, 'the meeting place');
        const had = many(id);
        for (let i = 0; i < 60 && many(id) === had; i++) {
            const t = await bot.trade(MATE, { give: [{ item: name, amount: 1 }], requestTimeout: 15_000, timeout: 60_000, retryOnBusy: true });
            if (!t.success) { if (i % 5 === 0) console.log('trade:', t.message); await sdk.waitForTicks(8); }
        }
        if (many(id) === had) throw new Error(`${MATE} never took item ${id}`);
        console.log(`gave ${MATE} item ${id}`);
    }
    async function receive(id: number) {
        await to(AT.bank, 'the meeting place');
        await bot.serveTrades({ from: mate, maxTrades: 1, timeout: 20 * 60_000 });
        if (!held(id)) throw new Error(`${MATE} did not bring item ${id}`);
        console.log(`got item ${id} from ${MATE}`);
    }
    async function straven() { if (!under()) { await go(AT.ladder, "the gang's ladder", 0); await use(LOC.ladderDown, "the gang's ladder", under); } await go(AT.straven, 'Straven', 1); }
    const reward = async () => { await to(AT.roald, 'King Roald'); await talk(NPC.roald, 'King Roald'); };

    let passed = false;   // the key (Phoenix) or half the shield (Black Arm) is with the other one
    const shield = ROLE === 'phoenix' ? async () => {
        if (many(ITEM.certificate) === 1) return reward();
        if (many(ITEM.certificate) > 1) { await give(ITEM.certificate, /^certificate$/i); return reward(); }
        if (held(ITEM.key) && !passed) { await give(ITEM.key, /key/i); passed = true; }
        if (!held(ITEM.half1)) {
            await straven(); await use(LOC.gangDoor, 'the gang door', () => me().worldZ <= 9779);
            await go(AT.chest, 'the chest', 2);
            if ((await sdk.scanNearbyLocs(6)).some(l => l.id === LOC.chest)) await use(LOC.chest, 'the chest', () => sdk.getNearbyLocs().some(l => l.id === LOC.chestOpen));
            await use(LOC.chestOpen, 'the open chest', () => held(ITEM.half1));
        }
        if (!held(ITEM.half2)) await receive(ITEM.half2);
        await to(AT.curator, 'the curator'); await talk(NPC.curator, 'the curator'); await q.listen(() => held(ITEM.certificate));
    } : async () => {
        if (held(ITEM.certificate)) return reward();
        if (!passed) {
            if (!held(ITEM.half2)) {
                if (me().level === 0) {
                    const inside = () => me().worldX > 3180 && me().worldX < 3196 && me().worldZ >= 3388 && me().worldZ < 3398;
                    if (!inside()) await to(AT.katrine, 'the hideout door', 2);   // the walk there can already let him in
                    if (!inside()) await use(LOC.armDoor, 'the hideout door', inside);
                    await go({ x: 3187, z: 3389 }, 'the stairs', 2); await use(LOC.stairs, 'the stairs', () => me().level === 1);
                }
                await go(AT.cupboard, 'the cupboard', 1);
                if ((await sdk.scanNearbyLocs(6)).some(l => l.id === LOC.cupboard)) await use(LOC.cupboard, 'the cupboard', () => sdk.getNearbyLocs().some(l => l.id === LOC.cupboardOpen));
                await use(LOC.cupboardOpen, 'the open cupboard', () => held(ITEM.half2), [], undefined, 2);
            }
            await give(ITEM.half2, /shield/i); passed = true;
        }
        await receive(ITEM.certificate);
    };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (q.near(AT.catherby, 60) && !held(ITEM.law)) await q.pack(AT.catherby, [[ITEM.law, 1], [ITEM.fire, 1], [ITEM.air, 3]]);   // samfish comes from the fishing spots
            if ((me().worldX < 3150 || me().worldX > 3290) && !held(ITEM.fire)) { await q.tele('camelot'); await q.pack(AT.seers, [[ITEM.law, 1], [ITEM.fire, 1], [ITEM.air, 3]]); }
            if (me().worldX < 3150 || me().worldX > 3290) await q.tele('varrock');
            await q.pack(AT.bank, [[ITEM.coins, 200], [ITEM.shark, 6]]);
            if (ROLE === 'phoenix') { await go(AT.reldo, 'Reldo'); await talk(NPC.reldo, 'Reldo', [/in search of a quest/i]); }
            else { await go(AT.tramp, 'the tramp', 3); await talk(NPC.tramp, 'the tramp', [/down this alleyway/i, /let me join/i]); }
        },
        read: async () => {
            await go(AT.reldo, 'the library'); if (!held(ITEM.book)) await use(LOC.bookcase, 'the bookcase', () => held(ITEM.book), [], undefined, 2);
            await sdk.sendUseItem(q.slot(ITEM.book)!.slot); await sdk.waitForTicks(4); await bot.closeInterface();
        },
        reldo: async () => { await go(AT.reldo, 'Reldo'); await talk(NPC.reldo, 'Reldo'); },
        baraek: async () => { await go(AT.baraek, 'Baraek'); await talk(NPC.baraek, 'Baraek', [/find the Phoenix Gang/i, /have 20 gold/i]); },
        straven: async () => {
            await straven();
            const door = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.gangDoor);
            if (door) await sdk.sendInteractLoc(door.x, door.z, door.id, 1);   // he only talks business to people who try the door
            await q.listen(() => false, [/I know who you are/i, /offer you my services/i]);
        },
        jonny: async () => {
            if (!held(ITEM.report)) {
                await to(AT.jonny, 'Jonny the Beard');
                const report = () => sdk.getGroundItems().some(g => g.id === ITEM.report);
                await q.fight(NPC.jonny, 'Jonny the Beard', report);
                await q.pickUp(ITEM.report, AT.jonny, 'the report', 6);
            }
            await straven(); await talk(NPC.straven, 'Straven');
        },
        katrine: async () => { await go(AT.katrine, 'Katrine'); await talk(NPC.katrine, 'Katrine', [/you're the Black Arm Gang/i, /tramp outside/i, /become a member/i, /give me a try/i, /no problem/i]); },
        crossbows: async () => {
            if (many(ITEM.crossbow) < 2) {
                if (!held(ITEM.key)) await receive(ITEM.key);
                if (me().level === 0) { await to(AT.store, 'the weapon store', 0); await use(LOC.storeDoor, 'the weapon store', () => me().worldZ <= 3385, [], ITEM.key); await use(LOC.ladderUp, 'the ladder', () => me().level === 1); }
                for (let i = 0; i < 12 && many(ITEM.crossbow) < 2; i++) {
                    const master = () => sdk.getNearbyNpcs().some(n => n.id === NPC.master && n.hp !== 0);
                    if (master()) await q.fight(NPC.master, 'the weaponsmaster', () => !master());
                    const bow = sdk.getGroundItems().filter(g => g.id === ITEM.crossbow).sort((a, b) => a.distance - b.distance)[0];
                    if (bow) await bot.pickupItem(bow); else await sdk.waitForTicks(10);
                }
                if (many(ITEM.crossbow) < 2) throw new Error('could not get two crossbows');
            }
            await to(AT.katrine, 'Katrine'); await talk(NPC.katrine, 'Katrine');
        },
        shield,
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
