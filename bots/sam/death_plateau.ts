import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Death Plateau, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/death_plateau.ts
const JOURNAL = 8438;
const ID = { bread: 2309, trout: 333, rawTrout: 335, salmon: 331, bar: 2351, ore: 440, rod: 309, feather: 314, coins: 995, ale: 1905, combo: 3102, iou: 3103, map: 3104, boots: 3105, spiked: 3107, cert: 3114, law: 563, air: 556, water: 555 };
const NPC = { denulth: 1060, saba: 1070, tenzing: 1071, harold: 1078, eohric: 1080, dunstan: 1082, fish: 328 };
const LOC = { furnace: 2781, fireplace: 2724, castleUp: 4626, castleDown: 4625, innUp: 1722, haroldDoor: 3747, caveIn: 3735, caveOut: 3736, hutDoor: 3745, hutBack: 3746, yardGate: 3725, stile: 3730 };
const DICE = { page: 6675, roll: 8421 };
export const AT = {
    seers: { x: 2726, z: 3491 }, baker: { x: 2655, z: 3313 }, furnace: { x: 2973, z: 3370 }, rods: { x: 3014, z: 3224 }, river: { x: 3108, z: 3433 }, denulth: { x: 2896, z: 3529 },
    castle: { x: 2898, z: 3562 }, inn: { x: 2905, z: 3536 }, innStairs: { x: 2913, z: 3538 }, cave: { x: 2857, z: 3577 }, hut: { x: 2823, z: 3555 }, smith: { x: 2921, z: 3573 }, stile: { x: 2817, z: 3561 }, plateau: { x: 2866, z: 3609 },
};
// "Red is North of Blue. Yellow is South of Purple. Green is North of Purple. Blue is West of Yellow. Purple is East of Red."
export const BALLS = { red: [3109, 2894, 3563], blue: [3110, 2894, 3562], yellow: [3111, 2895, 3562], purple: [3112, 2895, 3563], green: [3113, 2895, 3564] } as const;

export type Step = 'start' | 'eohric' | 'harold' | 'gamble' | 'read' | 'balls' | 'saba' | 'boots' | 'dunstan' | 'cert' | 'tenzing' | 'scout' | 'tell';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/honorary member/i, 'done'], [/I can start this quest/i, 'start'], [/should go and tell/i, 'tell'], [/I need to check/i, 'scout'],
        ...(/stone balls/i.test(text) ? [
            [/I gave Tenzing/i, 'tenzing'], [/Dunstan made me the Spiked/i, 'tenzing'], [/gave me a certificate/i, 'dunstan'], [/given Dunstan the certificate/i, 'dunstan'],
            [/Dunstan will help me/i, 'cert'], [/found the sherpa's house/i, 'dunstan'], [/Saba says/i, 'boots'], [/offered to help/i, 'saba'],
        ] : [
            [/turned out the IOU/i, 'balls'], [/wrote me an IOU/i, 'read'], [/bought the guard a drink/i, 'gamble'], [/says to buy the guard/i, 'harold'],
            [/Eohric said/i, 'harold'], [/wouldn't talk to me/i, 'eohric'], [/offered to help/i, 'eohric'],
        ])] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-500)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk);
    const count = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    const drop = async (...ids: number[]) => { for (const id of ids) while (q.held(id)) { await sdk.sendDropItem(q.slot(id)!.slot); await sdk.waitForTicks(1); } };
    /** Ten loaves, ten cooked trout and an iron bar, ending in Burthorpe. */
    async function supplies() {
        const got = () => count(ID.bread) >= 10 && count(ID.trout) >= 10 && (q.held(ID.bar) || q.held(ID.spiked));
        if (got()) return;
        if (!q.near(AT.seers, 60)) await q.tele('camelot');
        await q.go(AT.seers, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(AT.seers, [[ID.law, 3], [ID.air, 15], [ID.water, 2], [ID.coins, 12_000], [ID.feather, 25], [ID.ore, 8]], [ID.boots, ID.spiked, ID.combo, ID.iou, ID.cert]);
        await q.buy(ID.bread, 10, AT.baker, /^baker$/i, /^bread$/i);
        await q.tele('falador'); await q.go(AT.furnace, 'the furnace', 2);
        await q.use(LOC.furnace, 'an iron bar', () => q.held(ID.bar), [], ID.ore); await drop(ID.ore);
        await q.buy(ID.rod, 1, AT.rods, /^gerrant$/i, /^fly fishing rod$/i);
        await q.go(AT.river, 'Barbarian Village', 3);
        for (let i = 0; i < 80 && count(ID.rawTrout) < 10; i++) {
            const n = count(ID.rawTrout), s = sdk.getNearbyNpcs().filter(n => n.id === NPC.fish).sort((a, b) => a.distance - b.distance)[0];
            if (s) await bot.interactNpc(s, /lure/i);
            await sdk.waitForCondition(() => count(ID.rawTrout) > n || q.held(ID.salmon), 12_000).catch(() => {});
            await drop(ID.salmon);
        }
        if (count(ID.rawTrout) < 10) throw new Error('not enough trout');
        await drop(ID.rod, ID.feather, ID.water);
        await q.go(AT.smith, "Dunstan's smithy", 2);
        for (let i = 0; i < 20 && q.held(ID.rawTrout); i++) { const n = count(ID.rawTrout); await q.use(LOC.fireplace, 'cooked trout', () => count(ID.rawTrout) < n, [/all/i, /\bx\b/i, /10/, /trout/i], ID.rawTrout); }
        if (!got()) throw new Error(`short: ${count(ID.bread)} bread, ${count(ID.trout)} trout, bar ${q.held(ID.bar)}`);
    }
    const leaveCastle = async () => { if (q.me().level === 1 && q.me().worldZ > 3550) await q.use(LOC.castleDown, 'the castle stairs', () => q.me().level === 0); };
    async function eohric() {
        await q.go(AT.castle, 'the castle', 2);
        await q.use(LOC.castleUp, 'the castle stairs', () => q.me().level === 1);
        await q.talk(NPC.eohric, 'Eohric', [/guard that was on last night/i, /just looking/i]);
        await leaveCastle();
    }
    async function toHarold() {
        if (q.me().level === 0) { await q.go(AT.innStairs, 'the inn stairs', 2); await q.use(LOC.innUp, 'the inn stairs', () => q.me().level === 1); }
        if (q.me().worldZ > 3542 || q.me().worldX > 2908) { await q.go({ x: 2906, z: 3543 }, "Harold's door", 1); await q.use(LOC.haroldDoor, "Harold's door", () => q.me().worldZ <= 3542); }
    }
    async function leaveHarold() {
        await q.use(LOC.haroldDoor, "Harold's door", () => q.me().worldZ >= 3543);
        await q.go({ x: 2913, z: 3541 }, 'the inn stairs', 2);
        for (let i = 0; i < 4 && q.me().level; i++) await q.h.climb('down');
    }
    async function harold() {
        await q.buy(ID.ale, 1, AT.inn, /^tostig$/i, /^asgarnian ale$/i);
        await toHarold(); await q.talk(NPC.harold, 'Harold', [/on duty last night/i, /buy you a drink/i]); await leaveHarold();
    }
    // He starts with 100 coins and takes bets to 1000; betting one more than he has cleans him out on the first win.
    async function gamble() {
        await toHarold();
        for (let i = 0, bet = 101; i < 30 && !q.held(ID.iou); i++) {
            const before = count(ID.coins);
            if (before < bet) throw new Error(`only ${before} coins left to play with`);
            await q.talk(NPC.harold, 'Harold', [/like to gamble/i]);
            await sdk.waitForTicks(2); await sdk.sendCountDialog(bet);
            const page = () => { const p = sdk.getState()!.interface; return p.isOpen && p.interfaceId === DICE.page; };
            await q.listen(page);
            if (!page()) { console.log(`no dice: ${q.last()}`); continue; }
            await sdk.waitForTicks(11); await sdk.sendClickComponent(DICE.roll);   // his two dice first
            await sdk.waitForTicks(9); await bot.closeInterface(); await q.listen(() => false);
            console.log(`bet ${bet}: ${before} -> ${count(ID.coins)} coins${q.held(ID.iou) ? ', an IOU' : ''}`);
            if (count(ID.coins) < before) bet = Math.min(1000, bet * 2);
        }
        if (!q.held(ID.iou)) throw new Error('no IOU');
        await leaveHarold();
    }
    async function balls() {
        await q.go(AT.castle, 'the castle', 2);
        for (const [name, [id, x, z]] of Object.entries(BALLS)) {
            const there = () => sdk.getGroundItems().some(g => g.id === id && g.x === x && g.z === z);
            for (let i = 0; i < 5 && !there(); i++) {
                if (!q.held(id)) await q.pickUp(id, { x: 2893, z: 3563 }, `the ${name} ball`, 3);
                const l = (await sdk.scanNearbyLocs(8)).find(l => l.x === x && l.z === z && (l.id === 3676 || l.id === 3677));
                if (!l) throw new Error(`no mechanism at ${x}, ${z}`);
                await sdk.sendUseItemOnLoc(q.slot(id)!.slot, x, z, l.id);
                await sdk.waitForCondition(there, 5_000).catch(() => {});
            }
            console.log(`${name} ball ${there() ? 'placed' : 'NOT placed'} | ${q.last()}`);
        }
    }
    const outside = () => q.me().worldX >= 2823;
    async function tenzing() {
        if (outside() || !q.near(AT.hut, 6)) { await q.go(AT.hut, "the sherpa's hut", 1); await q.use(LOC.hutDoor, "the sherpa's door", () => !outside()); }
        await q.talk(NPC.tenzing, 'Tenzing', [/OK, I'll get those/i]);
    }
    /** Out of the door and the yard's gate: when that is shut the walker keeps opening the nearer hut door instead. */
    async function leaveHut() {
        await q.use(LOC.hutDoor, "the sherpa's door", outside);
        for (let i = 0; i < 5 && q.near(AT.hut, 1); i++) {
            await sdk.sendWalk(2824, 3555); await sdk.waitForTicks(3);
            const gate = (await sdk.scanNearbyLocs(3)).find(l => l.id === LOC.yardGate);
            if (gate) { await sdk.sendInteractLoc(gate.x, gate.z, gate.id, 1); await sdk.waitForTicks(3); }
            await sdk.sendWalk(2827, 3555); await sdk.waitForTicks(4);
        }
    }
    const dunstan = async () => { await q.go(AT.smith, "Dunstan's smithy", 2); await q.talk(NPC.dunstan, 'Dunstan', [/spikes on my/i, /still want them/i, /nothing, thanks/i]); };
    const denulth = async (answers: RegExp[]) => { await q.go(AT.denulth, "Denulth's tent", 2); await q.talk(NPC.denulth, 'Denulth', answers); };

    await leaveCastle();
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await supplies(); await denulth([/any quests for me/i, /try and find one/i]); },
        eohric, harold, gamble, balls,
        read: async () => { await sdk.sendUseItem(q.slot(ID.iou)!.slot); await q.listen(() => false); },
        saba: async () => {
            await q.go(AT.cave, "Saba's cave", 2); await q.use(LOC.caveIn, 'the cave', () => q.me().worldZ > 4000);
            await q.talk(NPC.saba, 'Saba', [/another way up/i]); await q.use(LOC.caveOut, 'the way out', () => q.me().worldZ < 4000);
        },
        boots: async () => { await tenzing(); await leaveHut(); },
        cert: async () => { await denulth([/that's all/i]); },
        dunstan: async () => { await supplies(); await dunstan(); },
        tenzing: async () => { await supplies(); await tenzing(); },
        scout: async () => {
            await q.use(LOC.hutBack, 'the back door', () => q.me().worldZ >= 3558); await q.go(AT.stile, 'the stile', 1);
            await q.use(LOC.stile, 'the stile', () => q.me().worldZ >= 3563); await q.go(AT.plateau, 'the secret way', 1); await sdk.waitForTicks(2);
            console.log(`secret way: ${q.last()}`);
            await q.go({ x: 2817, z: 3564 }, 'the stile', 1); await q.use(LOC.stile, 'the stile', () => q.me().worldZ <= 3561);
            await q.go({ x: 2820, z: 3558 }, 'the back door', 1); await q.use(LOC.hutBack, 'the back door', () => q.me().worldZ <= 3557); await leaveHut();
        },
        tell: async () => { if (q.near(AT.hut, 1)) await leaveHut(); await denulth([]); },
    });
}, { timeout: 90 * 60_000 });
