import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';
import { HERBS } from './jungle_potion';

// What Legends' Quest needs that no shop near him sells. Everything ends up in the bank, and what's there already is skipped, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/legends_kit.ts      without STEP it only lists what is missing
export const KIT = {
    cosmic: 564, orb: 567, lockpick: 1523, papyrus: 970, charcoal: 973, gold: 2357, snakeweed: 1526, ardrigal: 1528,
    opal: 1609, jade: 1611, topaz: 1613, sapphire: 1607, emerald: 1605, ruby: 1603, diamond: 1601,
};
const ORE = 444, GLASS = 1775, PIPE = 1785, SEAWEED = 401, SAND = 1783, ASH = 1781, CHISEL = 1755, PICKAXE = 1275, STAFF = 772, SWORD = 1305, SHARK = 385, COINS = 995;
const UNCUT: Record<number, number> = { [KIT.opal]: 1625, [KIT.jade]: 1627, [KIT.topaz]: 1629, [KIT.sapphire]: 1623, [KIT.emerald]: 1621, [KIT.ruby]: 1619, [KIT.diamond]: 1617 };
const RUNES: [number, number][] = [[563, 6], [556, 40], [555, 4], [557, 4], [554, 4]];   // for the teleports
const NPC = { being: 126, cart: 510 }, LOC = { ledge: 2303, bars: 2321, stairs: 1728, web: 733, furnace: 2781, range: 2728, gems: 2111, gold: [2098, 2099] };
const AT = {
    seers: { x: 2726, z: 3491 }, shed: { x: 3202, z: 3169 }, beings: { x: 3154, z: 9544 },
    pipe: { x: 2652, z: 3453 }, seaweed: { x: 2712, z: 3732 }, sand: { x: 2461, z: 3178 }, range: { x: 2444, z: 3188 }, furnace: { x: 2600, z: 3310 },
    web: { x: 2569, z: 3116 }, yanille: { x: 2569, z: 3121 }, ledge: { x: 2580, z: 9520 }, bars: { x: 2597, z: 9495 }, stairs: { x: 2620, z: 9496 }, lockpick: { x: 2615, z: 9571 },
    shop: { x: 2767, z: 3120 }, gold: { x: 2744, z: 3151 }, cart: { x: 2779, z: 3212 }, gems: { x: 2822, z: 3000 },
};

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, slot, held, go, use, tele, listen } = q;
    const many = (id: number) => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
    async function bank(): Promise<(id: number) => number> {
        if (!q.near(AT.seers, 60)) await tele('camelot');
        await go(AT.seers, 'the bank', 3);
        const r = await bot.openBank(); if (!r.success) throw new Error(`the bank won't open: ${r.message}`);
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(slot(id)!, -1);
        const has = new Map(sdk.getBankItems().map(i => [i.id, i.count]));
        await bot.closeBank();
        return id => has.get(id) ?? 0;
    }

    async function cosmics() {
        await q.pack(AT.seers, [...RUNES, [STAFF, 1], [SHARK, 12]]); await q.dress();
        await tele('lumbridge'); await go(AT.shed, 'the swamp shed', 2);
        await bot.equipItem(slot(STAFF)!);
        for (let i = 0; i < 4 && me().worldZ < 9000; i++) {
            const door = (await sdk.scanNearbyLocs(4)).filter(l => /door/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
            if (door) await bot.interactLoc(door, 1);
            await sdk.waitForCondition(() => me().worldZ > 9000, 6_000).catch(() => {});
        }
        if (me().worldZ < 9000) throw new Error(`not in Zanaris: ${q.last()}`);
        await bot.equipItem(slot(SWORD)!);
        await go(AT.beings, 'the otherworldly beings', 4);
        for (let i = 0; i < 900 && many(KIT.cosmic) < 3; i++) {
            await q.eat();
            const drop = sdk.getGroundItems().find(g => g.id === KIT.cosmic);
            if (drop) { await bot.pickupItem(drop); continue; }
            const n = sdk.getNearbyNpcs().filter(n => n.id === NPC.being && n.hp !== 0 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (n && !me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => me().hp < 55 || sdk.getGroundItems().some(g => g.id === KIT.cosmic), 3_000).catch(() => {});
        }
        if (many(KIT.cosmic) < 3) throw new Error('no cosmic runes from the otherworldly beings');
    }
    async function orb() {
        await q.pack(AT.seers, RUNES, [PIPE, GLASS]);
        if (!held(PIPE)) await q.pickUp(PIPE, AT.pipe, 'the glassblowing pipe', 0);
        if (!held(GLASS)) {
            await q.pickUp(SEAWEED, AT.seaweed, 'seaweed', 3);
            await q.pickUp(SAND, AT.sand, 'the bucket of sand', 0);
            await go(AT.range, 'the range', 1); await use(LOC.range, 'the range', () => held(ASH), [], SEAWEED);
            await go(AT.furnace, 'the furnace', 1); await use(LOC.furnace, 'the furnace', () => held(GLASS), [], SAND);
        }
        for (let i = 0; i < 4 && !held(KIT.orb); i++) { await sdk.sendUseItemOnItem(slot(PIPE)!.slot, slot(GLASS)!.slot); await listen(() => held(KIT.orb), [/orb\s*$/i]); }
        if (!held(KIT.orb)) throw new Error(`no orb: ${q.last()}`);
    }
    /** The back of Yanille's agility dungeon: a ledge, monkey bars and some stairs. */
    async function lockpick() {
        await q.pack(AT.seers, [...RUNES, [SHARK, 12]]); await q.dress();
        const past = { ledge: () => me().worldZ < 9514 && me().worldZ > 9000, bars: () => me().worldZ < 9491 && me().worldZ > 9000, stairs: () => me().worldZ > 9550 };
        await go(AT.web, 'the webs', 1);
        for (let i = 0; i < 10 && me().worldZ < 3119; i++) {   // cut with his sword, and they grow back
            await sdk.sendInteractLoc(2569, 3118, LOC.web, 1); await sdk.waitForTicks(4); await sdk.sendWalk(AT.yanille.x, AT.yanille.z); await sdk.waitForTicks(5);
        }
        await go(AT.yanille, 'the dungeon stairs', 2); await h.climb('down', /^staircase$/i);
        if (me().worldZ < 9000) throw new Error(`not in the dungeon: ${h.pos()}`);
        for (let i = 0; i < 5 && !past.ledge(); i++) { await q.eat(); await go(AT.ledge, 'the ledge', 0); await use(LOC.ledge, 'the ledge', past.ledge).catch(e => { if (i === 4) throw e; }); }   // a slip drops him in the pit
        for (let i = 0; i < 5 && !past.bars(); i++) { await q.eat(); await go(AT.bars, 'the monkey bars', 1); await use(LOC.bars, 'the monkey bars', past.bars).catch(e => { if (i === 4) throw e; }); }
        await go(AT.stairs, 'the stairs down', 2); await use(LOC.stairs, 'the stairs down', past.stairs);
        await q.pickUp(KIT.lockpick, AT.lockpick, 'the lockpick', 1);
    }
    async function toKaramja(items: [number, number][], maybe: number[] = []) {
        await q.pack(AT.seers, [[COINS, 3000], ...RUNES, [SHARK, 5], ...items], maybe); await q.dress();
        await go(DOCKS.ardougne, 'the ship', 3); await sail(bot, sdk, DOCKS.ardougne);
    }
    /** Mines until `ok`; `ids` are the rocks that still have something in them. */
    async function mine(ids: number[], what: string, ok: () => boolean, between: () => Promise<unknown> = async () => {}) {
        for (let i = 0; i < 500 && !ok(); i++) {
            await q.eat();
            const n = sdk.getInventory().length, rock = (await sdk.scanNearbyLocs(12)).filter(l => ids.includes(l.id)).sort((a, b) => a.distance - b.distance)[0];
            if (rock) { await sdk.sendInteractLoc(rock.x, rock.z, rock.id, 1); await sdk.waitForCondition(() => sdk.getInventory().length > n, 12_000).catch(() => {}); } else await sdk.waitForTicks(8);
            await h.chat(); await between();
        }
        if (!ok()) throw new Error(`not enough ${what}: ${q.last()}`);
    }
    /** Cuts what is still missing; opal, jade and topaz can break. */
    async function cut(ids: number[]) {
        for (const id of ids) while (!held(id) && held(UNCUT[id]!)) {
            const left = many(UNCUT[id]!); await sdk.sendUseItemOnItem(slot(CHISEL)!.slot, slot(UNCUT[id]!)!.slot);
            await listen(() => many(UNCUT[id]!) < left);
            if (many(UNCUT[id]!) === left) throw new Error(`could not cut item ${UNCUT[id]}: ${q.last()}`);
        }
    }
    async function island(need: (id: number, n?: number) => boolean) {
        const SOFT = [KIT.opal, KIT.jade, KIT.topaz], gems = SOFT.filter(id => need(id)), gold = need(KIT.gold, 4) && need(ORE, 4);
        await toKaramja([[PICKAXE, 1], [CHISEL, 1]]);
        if (gold) { await go(AT.gold, 'the gold rocks', 3); await mine(LOC.gold, 'gold ore', () => many(ORE) >= 6); }
        for (const [id, name] of [[KIT.papyrus, /^papyrus$/i], [KIT.charcoal, /^charcoal$/i]] as const) if (need(id, 4)) await q.buy(id, 4, AT.shop, /^jiminua$/i, name);
        if (sdk.getInventory().length > 20) return tele('camelot');   // the herbs and gems need room: a trip of their own
        for (const [id, herb] of [[KIT.snakeweed, HERBS.snakeweed], [KIT.ardrigal, HERBS.ardrigal]] as const) {
            if (!need(id)) continue;
            await go(herb.at, 'the herb', 2); await use(herb.loc, 'the herb', () => held(herb.dirty), [], undefined, 2);
            for (let i = 0; i < 4 && !held(herb.dirty + 1); i++) { await sdk.sendUseItem(slot(herb.dirty)!.slot); await sdk.waitForCondition(() => held(herb.dirty + 1), 4_000).catch(() => {}); }
        }
        if (gems.length) {
            await go(AT.cart, 'the cart', 2);
            await q.talk(NPC.cart, 'the cart driver', [/^yes please/i]); await listen(() => q.near(AT.gems, 60), [/^yes please/i]);
            await go(AT.gems, 'the gem rocks', 2);
            await mine([LOC.gems], 'gems', () => gems.every(held), async () => {
                await cut(gems);
                const spare = Object.values(UNCUT).flatMap(id => sdk.getInventory().filter(i => i.id === id)); if (sdk.getInventory().length > 25) for (const s of spare) await sdk.sendDropItem(s.slot);
            });
        }
        await tele('camelot');
    }
    async function smelt() {
        await q.pack(AT.seers, RUNES, [[ORE, 12]]); const n = many(ORE);
        await go(AT.furnace, 'the furnace', 1);
        for (let i = 0; i < 3 * n && held(ORE); i++) { const left = many(ORE); await sdk.sendUseItemOnLoc(slot(ORE)!.slot, 2601, 3310, LOC.furnace); await listen(() => many(ORE) < left); }
        if (many(KIT.gold) < 2) throw new Error(`only ${many(KIT.gold)} gold bars: ${q.last()}`);
    }
    async function hardGems(ids: number[]) { await q.pack(AT.seers, [[CHISEL, 1], ...ids.map(id => [UNCUT[id]!, 1] as [number, number])]); await cut(ids); }

    for (let round = 0; round < 12; round++) {
        const has = await bank(), need = (id: number, n = 1) => has(id) < n;
        const missing = Object.entries(KIT).filter(([k, id]) => need(id, k === 'cosmic' ? 3 : k === 'gold' || k === 'papyrus' || k === 'charcoal' ? 4 : 1)).map(([k]) => k);
        console.log(`next: ${missing.length ? `missing ${missing.join(', ')}` : 'done'} | ${h.pos()} hp ${me().hp}`);
        if (!missing.length || process.env.STEP !== 'go') return;
        const hard = [KIT.sapphire, KIT.emerald, KIT.ruby, KIT.diamond].filter(id => need(id));
        if (hard.length) await hardGems(hard);
        else if (need(KIT.gold, 4) && has(ORE) >= 4) await smelt();
        else if (need(KIT.orb)) await orb();
        else if (need(KIT.lockpick)) await lockpick();
        else if (need(KIT.cosmic, 3)) await cosmics();
        else await island(need);
    }
    throw new Error('still not everything');
}, { timeout: 5 * 60 * 60_000 });

if (import.meta.main) await main();
