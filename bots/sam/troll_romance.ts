import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { trollheim } from '../shared/trollheim';

// Troll Romance, start to finish (after Eadgar's Ruse, for the Trollheim teleport). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/troll_romance.ts
const JOURNAL = 11858, SHARK = 385;
const ID = { law: 563, air: 556, water: 555, earth: 557, fire: 554, coins: 995, wax: 30, repellent: 28, yew: 1515, rope: 954, ore: 440, bar: 2351, bucket: 1925, tin: 1887, tar: 1939, sled: 4083, waxedSled: 4084, sledWax: 4085, flower: 4086, sword: 1305 };
const NPC = { tenzing: 1071, dunstan: 1082, ug: 1553, aga: 1554, arrg: 1555, arrgFight: 1556 };
const LOC = { hive: 68, furnace: 2781, hutDoor: 3745, caveIn: 5007, crevasse: 5025, run: 5015, flowers: 5006 };
/** Where he walks: [level, from x, from z, to x, to z]. */
export const WALKS = {
    shop: [0, 2757, 3478, 2804, 3432], hive: [0, 2804, 3432, 2760, 3445], tar: [0, 3222, 3218, 3173, 3179], smith: [0, 2965, 3380, 2921, 3573], furnace: [0, 2965, 3380, 2973, 3370], hut: [0, 2965, 3380, 2823, 3555],
    ug: [1, 2841, 10108, 2828, 10066], aga: [1, 2841, 10108, 2829, 10103], arrg: [1, 2841, 10108, 2829, 10094], cave: [0, 2890, 3679, 2822, 3743], ice: [0, 2803, 10187, 2772, 10232], slope: [0, 2778, 3869, 2772, 3836], flowers: [0, 2790, 3794, 2780, 3782],
} as const;
type Place = keyof typeof WALKS;

export type Step = 'start' | 'aga' | 'tenzing' | 'dunstan' | 'wax' | 'flower' | 'ug' | 'arrg';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/I can start this quest/i, 'start'], [/talk to Ug to get my reward/i, 'ug'], [/have to defeat Arrg/i, 'arrg'], [/should give the Trollweiss to Ug/i, 'ug'], [/need to get the Trollweiss/i, 'flower'], [/need to get wax/i, 'wax'],
        [/I need some yew or maple logs/i, 'dunstan'], [/talk to Dunstan about the sled/i, 'dunstan'], [/ask someone about Trollweiss/i, 'tenzing'], [/should speak to Aga/i, 'aga']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { at, inside, floorOne } = trollheim(bot, sdk, q);
    const SEERS = { x: 2726, z: 3491 }, go = (p: Place, d = 1) => q.go({ x: WALKS[p][3], z: WALKS[p][4] }, p, d);
    const pray = async (on: boolean) => { if (sdk.isPrayerActive('protect_from_melee') !== on) { await sdk.sendTogglePrayer('protect_from_melee'); await sdk.waitForTicks(1); } };
    const KEEP = [ID.wax, ID.bar, ID.bucket, ID.tin, ID.tar, ID.sled, ID.waxedSled, ID.sledWax, ID.flower];
    async function bank(items: [number, number][], maybe: number[] = []) {
        if (!q.near(SEERS, 60)) await q.tele('camelot');
        await q.go(SEERS, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(SEERS, [[ID.law, 8], [ID.air, 30], [ID.fire, 8], [ID.water, 2], [ID.earth, 1], ...items], [...KEEP, ...maybe]);
    }
    const toUg = async () => { await bank([[SHARK, 16]]); await q.tele('trollheim'); };
    const upstairs = async () => { if (!inside()) await toUg(); await floorOne(async () => {}); };
    /** Everything the sled needs, bought and gathered in one round that ends in Falador. */
    async function shopping() {
        const has = (id: number) => q.held(id) || q.held(ID.sled) || q.held(ID.waxedSled);
        if (q.held(ID.waxedSled) || (q.held(ID.sledWax) && has(ID.bar)) || (has(ID.bar) && q.held(ID.wax) && q.held(ID.tar) && q.held(ID.tin))) return;
        await bank([[ID.coins, 500], [ID.yew, 1], [ID.rope, 1], [ID.ore, 8], [SHARK, 4]], [ID.repellent]);
        if (!q.held(ID.repellent)) await q.pickUp(ID.repellent, { x: 2807, z: 3450 }, 'insect repellent');
        await go('shop', 2);
        if (!q.held(ID.wax)) await q.buy(ID.bucket, 1, { x: 2804, z: 3432 }, /^arhein$/i, /^bucket$/i);
        await q.buy(ID.tin, 1, { x: 2804, z: 3432 }, /^arhein$/i, /^cake tin$/i);
        await go('hive', 3);
        for (let i = 0; i < 5 && !q.held(ID.wax); i++) for (const id of [ID.repellent, ID.bucket]) {
            const hive = (await sdk.scanNearbyLocs(10)).filter(l => l.id === LOC.hive).sort((a, b) => a.distance - b.distance)[0];
            if (!hive || !q.held(id)) continue;
            await sdk.sendUseItemOnLoc(q.slot(id)!.slot, hive.x, hive.z, hive.id);
            await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {}); await q.h.chat();
        }
        if (!q.held(ID.wax)) throw new Error(`no wax: ${q.last()}`);
        if (!q.held(ID.tar)) { await q.tele('lumbridge'); await q.pickUp(ID.tar, { x: 3173, z: 3179 }, 'swamp tar', 4); }
        await q.tele('falador');
        if (!has(ID.bar)) { await go('furnace', 2); await q.use(LOC.furnace, 'an iron bar', () => q.held(ID.bar), [], ID.ore); }
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await upstairs(); await go('ug', 2); await q.talk(NPC.ug, 'Ug', [/what seems to be the problem/i, /see what I can do/i]); },
        aga: async () => { await upstairs(); await go('aga', 2); await q.talk(NPC.aga, 'Aga', [/love life/i, /got to go/i]); },
        tenzing: async () => {
            await shopping();
            await go('hut'); await q.use(LOC.hutDoor, "Tenzing's door", () => at().x < 2823);
            await q.talk(NPC.tenzing, 'Tenzing', [/where I can find Trollweiss/i, /need to make such a sled/i]);
            await q.use(LOC.hutDoor, "Tenzing's door", () => at().x >= 2823);
        },
        dunstan: async () => { await shopping(); await go('smith', 2); await q.talk(NPC.dunstan, 'Dunstan', [/I need a sled/i, /^yes\.?$/i, /^see you/i, /nothing, thanks/i]); },
        wax: async () => { await shopping(); if (!q.held(ID.sledWax)) await q.mix(ID.tar, ID.wax, ID.sledWax); await q.mix(ID.sledWax, ID.sled, ID.waxedSled); },
        flower: async () => {
            await bank([[SHARK, 14]]);
            if (!q.held(ID.waxedSled)) throw new Error('the waxed sled is gone');
            await q.tele('trollheim'); await go('cave'); await q.use(LOC.caveIn, 'the ice cave', () => at().z > 9000);
            await go('ice'); await q.eat(); await q.use(LOC.crevasse, 'the crevasse', () => at().z < 9000);
            await go('slope'); await sdk.sendUseItem(q.slot(ID.waxedSled)!.slot, 2); await sdk.waitForCondition(() => !q.held(ID.waxedSled), 5_000);   // its option is Ride, not Wield
            for (let i = 0; i < 4 && at().z > 3800; i++) {
                const l = (await sdk.scanNearbyLocs(6)).find(l => l.id === LOC.run);
                if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1);
                await sdk.waitForCondition(() => at().z < 3796, 30_000).catch(() => {});
            }
            if (at().z > 3800) throw new Error(`the sled won't go: ${q.last()}`);
            await sdk.waitForTicks(4); await go('flowers', 2);
            await q.use(LOC.flowers, 'a Trollweiss', () => q.held(ID.flower), [], undefined, 2);
            console.log('picked the Trollweiss');
        },
        ug: async () => { await upstairs(); await go('ug', 2); await q.talk(NPC.ug, 'Ug', []); },
        arrg: async () => {
            await upstairs(); await go('arrg', 2); await pray(true); await q.talk(NPC.arrg, 'Arrg', [/here to kill you/i]);
            const foe = () => sdk.getNearbyNpcs().find(n => n.id === NPC.arrgFight);
            await sdk.waitForCondition(() => !!foe(), 10_000);
            await q.fight(NPC.arrgFight, 'Arrg', () => !foe());
            await pray(false);
        },
    });
}, { timeout: 120 * 60_000 });
