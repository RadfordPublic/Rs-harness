import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from './lib';

// Any bot's herbs into potions, at Falador west bank: identify, fill vials, mix what the bank has the second ingredient for, then fetch
// snape grass (the only three spawns are by the Crafting Guild) for prayer potions and eyes of newt (Taverley) for super attack.
//   . bots/shared/busy.sh; bun --env-file=bots/samrange/bot.env bots/shared/brew.ts
//   GUAM=1 makes attack potions too   MAX_MINUTES=480
const DEADLINE = Date.now() + Number(process.env.MAX_MINUTES ?? 480) * 60_000;
const BANK = { x: 2946, z: 3368 }, FOUNTAIN = { x: 2949, z: 3381 }, JATIX = { x: 2899, z: 3427 };
const SNAPE: Pt[] = [{ x: 2906, z: 3297 }, { x: 2907, z: 3295 }, { x: 2917, z: 3274 }];
export const WATER = 227, EMPTY = 229, NEWT = 221, GRASS = 231, COINS = 995;
/** herb: [unidentified, clean, level to identify it], cheapest first. */
export const HERBS = { guam: [199, 249, 1], marrentill: [201, 251, 5], tarromin: [203, 253, 11], harralander: [205, 255, 20], ranarr: [207, 257, 25], irit: [209, 259, 40], lantadyme: [2485, 2481, 67], dwarf: [217, 267, 70] } as const;
/** In the order they are made. */
export const POTIONS = [
    { name: 'prayer potion', herb: 257, unf: 99, second: GRASS, out: 139, level: 38 },
    { name: 'super attack', herb: 259, unf: 101, second: NEWT, out: 145, level: 45 },
    { name: 'magic potion', herb: 2481, unf: 2483, second: 3138, out: 3042, level: 76 },
    { name: 'antifire', herb: 2481, unf: 2483, second: 241, out: 2454, level: 69 },
    { name: 'ranging potion', herb: 267, unf: 109, second: 245, out: 169, level: 72 },
    { name: 'attack potion', herb: 249, unf: 91, second: NEWT, out: 121, level: 3 },
];

type Stock = (id: number) => number;
/** What to identify next: a herb that some potion wants, else (short of the level for prayer potions) the best one there is. */
export function nextHerb(level: number, bank: Stock): readonly [number, number, number] | undefined {
    const can = Object.values(HERBS).filter(h => bank(h[0]) && level >= h[2]).reverse();
    return can.find(h => h[1] !== 249 && POTIONS.some(p => p.herb === h[1])) ?? (level < 38 ? can[0] : undefined);
}
/** How many of a potion the bank can make right now. */
export const makeable = (p: typeof POTIONS[number], level: number, bank: Stock) =>
    level < p.level ? 0 : Math.min(bank(p.second), bank(p.unf) + Math.min(bank(p.herb), bank(WATER)));

/** What a potion waits for once the bank can make no more of it: empty vials to fill, its second ingredient, or nothing (used up). */
export const after = (p: typeof POTIONS[number], bank: Stock): 'fill' | 'fetch' | undefined =>
    !bank(p.unf) && !(bank(p.herb) && bank(WATER) + bank(EMPTY)) ? undefined : bank(p.second) ? 'fill' : 'fetch';

const main = () => runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), level = () => sdk.getSkill('Herblore')!.baseLevel;
    const slots = (id: number) => sdk.getInventory().filter(i => i.id === id), held = (id: number) => slots(id).reduce((n, i) => n + i.count, 0);
    const bank: Stock = id => sdk.getBankItems().filter(i => i.id === id).reduce((n, i) => n + i.count, 0);
    let made = 0;

    async function openBank() {
        const p = sdk.getState()!.player!;
        if (Math.hypot(p.worldX - BANK.x, p.worldZ - BANK.z) > 4) await h.walk(BANK, 'falador west bank');
        const r = await bot.openBank();
        if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(slots(id)[0]!, -1);
        if (sdk.getInventory().length) throw new Error('could not bank everything');
    }
    async function take(id: number, n: number) {
        const it = sdk.getBankItems().find(i => i.id === id);
        if (it && n > 0) await bot.withdrawItem(it, Math.min(n, it.count));
    }
    /** Clicks four things a tick (the server reads five) until `left` is 0. */
    async function clicks(what: string, left: () => number, click: (i: number) => Promise<unknown>) {
        for (let stalls = 0; left() > 0;) {
            const before = left();
            for (let i = 0; i < Math.min(4, before); i++) await click(i);
            await sdk.waitForCondition(() => left() <= Math.max(0, before - 4), 1_500).catch(() => {});
            if (sdk.getState()!.dialog.isOpen) await bot.dismissBlockingUI();   // a level gained
            stalls = left() < before ? 0 : stalls + 1;
            if (stalls > 5) throw new Error(`stuck: ${what}: ${h.messages().slice(-3).join(' | ')}`);
        }
    }
    const combine = (a: number, b: number, what: string) => clicks(what, () => Math.min(slots(a).length, slots(b).length), i => sdk.sendUseItemOnItem(slots(a)[i]!.slot, slots(b)[i]!.slot));

    async function identify() {
        for (let n = 0; ; n++) {
            await openBank();
            const next = nextHerb(level(), bank);
            if (!next) return;
            await take(next[0], 28); await bot.closeBank();
            await clicks(`identifying ${next[0]}`, () => slots(next[0]).length, i => sdk.sendUseItem(slots(next[0])[i]!.slot));
            if (n % 20 === 0) console.log(`identifying: Herblore ${level()}`);
        }
    }
    async function fill(want: number) {
        for (;;) {
            await openBank();
            if (bank(WATER) >= want || !bank(EMPTY)) return;
            await take(EMPTY, 28); await bot.closeBank();
            await h.walk(FOUNTAIN, 'fountain', 2);
            const f = (await sdk.scanNearbyLocs(8)).find(l => /fountain|well|pump/i.test(l.name));
            if (!f) throw new Error('no fountain');
            for (let stalls = 0; held(EMPTY) && stalls < 8;) {
                const before = held(EMPTY);
                await sdk.sendUseItemOnLoc(slots(EMPTY)[0]!.slot, f.x, f.z, f.id);
                for (let last = before, still = 0; held(EMPTY) && still < 6;) { await sdk.waitForTicks(1); if (held(EMPTY) < last) { last = held(EMPTY); still = 0; } else still++; }
                stalls = held(EMPTY) < before ? 0 : stalls + 1;
            }
            if (held(EMPTY)) throw new Error(`the vials won't fill: ${h.messages().slice(-2).join(' | ')}`);
        }
    }
    async function mix(p: typeof POTIONS[number]) {
        for (;;) {
            await openBank();
            const n = Math.min(14, makeable(p, level(), bank));
            if (!n) return;
            const unf = Math.min(n, bank(p.unf));
            // herb, water and the second ingredient together fit nine times
            const now = unf || Math.min(n, 9);
            if (unf) await take(p.unf, now); else { await take(p.herb, now); await take(WATER, now); }
            await take(p.second, now); await bot.closeBank();
            if (!unf) await combine(p.herb, WATER, `${p.name}, the herb`);
            await combine(p.second, p.unf, p.name);
            made += held(p.out);
            console.log(`${new Date().toTimeString().slice(0, 5)} ${p.name}: ${held(p.out)} more, ${made} potions in all | Herblore ${level()}`);
        }
    }
    async function grass() {
        await h.walk(SNAPE[0]!, 'snape grass', 2);
        const end = Date.now() + 10 * 60_000;
        for (let i = 0; h.freeSlots() > 0 && Date.now() < end; i++) {
            const spot = SNAPE[i % SNAPE.length]!, p = sdk.getState()!.player!;
            if (Math.hypot(p.worldX - spot.x, p.worldZ - spot.z) > 2) await bot.walkTo(spot.x, spot.z, 1);
            const g = sdk.getGroundItems().find(g => g.id === GRASS && Math.hypot(g.x - spot.x, g.z - spot.z) <= 1);
            if (g) await bot.pickupItem(g);
        }
        if (!held(GRASS)) throw new Error('ten minutes without any snape grass');
    }
    async function newts() {
        await take(COINS, 1_000); await bot.closeBank();
        await h.walk(JATIX, 'jatix');
        if (!(await bot.openShop(/jatix/i)).success) throw new Error(`jatix's shop won't open at ${h.pos()}`);
        await bot.buyFromShop(/^eye of newt$/i, h.freeSlots()); await bot.closeShop();
        if (!held(NEWT)) throw new Error('no eyes of newt for sale');
    }

    await bot.closeInterface();
    await identify();
    for (const p of POTIONS) {
        if (p.herb === 249 && !process.env.GUAM || level() < p.level) continue;
        const fetch = p.second === GRASS ? grass : p.second === NEWT ? newts : undefined;
        for (;;) {
            await openBank();
            await fill(Math.min(28, bank(p.herb)));
            await mix(p);
            const next = after(p, bank);
            if (!next || Date.now() > DEADLINE) break;
            if (next === 'fill') continue;
            if (!fetch) break;
            if (fetch === grass) await bot.closeBank();
            await fetch();
        }
        await identify();   // the levels gained may open the next herb
        console.log(`${p.name}: ${bank(p.out)} in the bank, ${bank(p.herb)} herbs, ${bank(p.second)} of the second ingredient and ${bank(WATER)} vials of water left`);
    }
    await bot.closeBank();
    console.log(`DONE ${made} potions made | Herblore ${level()}`);
}, { timeout: DEADLINE - Date.now() + 30 * 60_000 });
if (import.meta.main) await main();
