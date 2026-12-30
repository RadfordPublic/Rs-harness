import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';

// Holy Grail, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/holy_grail.ts
// Needs Merlin's Crystal done, and Excalibur in the bank: nothing else kills the Black Knight Titan (level 120).
const JOURNAL = 7364;
const ITEM = { napkin: 15, whistle: 16, bell: 17, grail: 19, excalibur: 35, shark: 385, fire: 554, water: 555, air: 556, law: 563, coins: 995 };
const NPC = { percival: 211, merlin: 213, priest: 216, galahad: 218, fisherman: 219, fisherKing: 220, titan: 221, arthur: 251 };
const LOC = { whistleDoor: 22, sacks: 23, workshop: 24, stairs: 1725, spiral: 1738, ladder: 1747 };
const AT = {
    seers: { x: 2724, z: 3493 }, falador: { x: 2946, z: 3369 }, arthur: { x: 2764, z: 3514 }, camelotStairs: { x: 2752, z: 3510 }, workshop: { x: 2764, z: 3504 },
    monks: { x: 3046, z: 3236 }, priest: { x: 2851, z: 3348 }, galahad: { x: 2612, z: 3473 }, manor: { x: 3108, z: 3356 }, whistleDoor: { x: 3106, z: 3362 }, whistles: { x: 3107, z: 3359 },
    heads: { x: 2741, z: 3235 }, titan: { x: 2793, z: 4721 }, fisherman: { x: 2802, z: 4707 }, bell: { x: 2762, z: 4694 }, spiral: { x: 2761, z: 4682 }, fisherKing: { x: 2762, z: 4687 },
    sacks: { x: 2960, z: 3506 }, newSpiral: { x: 2647, z: 4684 }, newLadder: { x: 2650, z: 4684 }, grail: { x: 2649, z: 4684 },
};
const GEAR = [1163, 1725, ITEM.excalibur, 1127, 1079];   // the usual rune, with Excalibur

export type Step = 'start' | 'merlin' | 'entrana' | 'fisherKing' | 'percival' | 'grail' | 'arthur';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/I should take it to Arthur/i, 'arthur'], [/I should follow him to the Castle/i, 'grail'], [/has asked me to find his/i, 'percival'],
        [/need to find a weapon|According to a Crone/i, 'fisherKing'], [/Merlin suggested two things/i, 'entrana'], [/should start my quest by speaking to Merlin/i, 'merlin'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, slot, held, go, use, talk, tele } = q;
    const inRealm = () => me().worldZ > 4600 && me().worldZ < 4800, whistles = () => h.count(/^magic whistle$/i);
    const kit = async () => {
        await q.pack(AT.seers, [[ITEM.coins, 500], [ITEM.law, 8], [ITEM.air, 40], [ITEM.water, 4], [ITEM.fire, 4], [ITEM.shark, 14]], [ITEM.napkin, ITEM.whistle, ITEM.whistle, ITEM.bell, ITEM.grail]);
        await q.dress(GEAR);
    };
    const arthur = async (answers: RegExp[] = []) => { await go(AT.arthur, 'King Arthur'); await talk(NPC.arthur, 'King Arthur', answers); };
    const blow = async (ok: () => boolean) => {
        for (let i = 0; i < 4 && !ok(); i++) { await sdk.sendUseItem(slot(ITEM.whistle)!.slot); await sdk.waitForCondition(ok, 5_000).catch(() => {}); await h.chat(); }
        if (!ok()) throw new Error(`the whistle did nothing at ${h.pos()}: ${q.last()}`);
        await sdk.waitForTicks(2); console.log('blew the whistle:', h.pos());
    };
    /** Galahad's napkin makes two whistles appear at the top of Draynor Manor. One goes to Percival, so it takes both. */
    async function fetchWhistles() {
        if (whistles() >= 2) return;
        if (!held(ITEM.napkin)) { await go(AT.galahad, 'Galahad'); await talk(NPC.galahad, 'Galahad', [/quest to find the Holy Grail/i, /Why did you leave/i, /lost the holy table napkin/i]); }
        if (!held(ITEM.napkin)) throw new Error('Galahad gave no napkin');
        await tele('varrock'); await go(AT.manor, 'the manor', 3);
        for (let i = 0; i < 8 && me().level < 2; i++) await h.climb('up', /stair|ladder/i);
        if (me().level < 2) throw new Error(`stuck: no way up the manor at ${h.pos()}`);
        const lying = () => sdk.getGroundItems().filter(g => g.id === ITEM.whistle);
        await go(AT.whistleDoor, 'the whistle door', 1); await use(LOC.whistleDoor, 'the whistle door', () => lying().length > 0);
        await go(AT.whistles, 'the whistles', 1);
        for (let i = 0; i < 10 && whistles() < 2; i++) { const w = lying()[0]; if (w) await bot.pickupItem(w); await sdk.waitForTicks(1); }
        if (whistles() < 2) throw new Error(`only ${whistles()} whistles`);
        await tele('camelot');
    }
    /** To where the six heads face, and into the Fisher King's realm. */
    async function cross() {
        if (inRealm()) return;
        if (me().worldX > 2800 || me().worldZ > 3240 || me().worldZ < 3140) { await go(DOCKS.ardougne, 'the Ardougne dock', 3); await sail(bot, sdk, DOCKS.ardougne); }
        await go(AT.heads, 'where the heads face', 1); await blow(inRealm);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await kit(); await arthur([/Tell me of this quest/i, /I'd enjoy trying that/i]); },
        merlin: async () => {
            if (me().level === 0) { await go(AT.camelotStairs, 'the castle stairs', 1); await use(LOC.stairs, 'the castle stairs', () => me().level === 1); }
            const merlin = () => sdk.getNearbyNpcs().some(n => n.id === NPC.merlin);
            await go(AT.workshop, 'the workshop', 1); await use(LOC.workshop, 'the workshop door', merlin);   // he appears as you walk in
            await talk(NPC.merlin, 'Merlin', [/Thank you for the advice/i]);
        },
        entrana: async () => {   // the monks let nobody sail with weapons or armour
            await tele('falador'); await go(AT.falador, 'the bank', 3); await q.strip(); await bot.closeBank();
            await q.pack(AT.falador, [[ITEM.law, 1], [ITEM.air, 5]]);
            await go(AT.monks, 'the monks of Entrana');
            await h.talk(/^monk of entrana$/i, [/ready to go/i]);
            await sdk.waitForCondition(s => s.player!.worldX < 2900, 30_000).catch(() => {}); await sdk.waitForTicks(3);
            if (me().worldX >= 2900) throw new Error(`stuck: not on Entrana: ${q.last()}`);
            for (let i = 0; i < 3 && me().level > 0; i++) {
                const plank = (await sdk.scanNearbyLocs(8)).find(l => /gangplank/i.test(l.name));
                if (plank) await bot.interactLoc(plank, 1);
                await sdk.waitForCondition(s => s.player!.level === 0, 6_000).catch(() => {});
            }
            await go(AT.priest, 'the high priest'); await talk(NPC.priest, 'the high priest', [/I will go searching/i]);
            await q.listen(() => false, [/I will go searching/i]);
            await tele('camelot'); await kit();
        },
        fisherKing: async () => {
            if (!inRealm()) {
                if (!sdk.getEquipment().some(e => e.id === ITEM.excalibur)) await kit();
                await fetchWhistles(); await cross();
            }
            if (me().level === 0) {
                if (me().worldX > 2791) {
                    const beaten = () => h.messages().some(m => /defeated the Black Knight Titan/i.test(m));
                    await go(AT.titan, 'the Titan', 2); await q.fight(NPC.titan, 'the Black Knight Titan', beaten);
                }
                if (me().worldZ > 4692 || me().worldX > 2780) {   // outside the castle: only the bell gets you in
                    if (!held(ITEM.bell)) {
                        await go(AT.fisherman, 'the fisherman'); await talk(NPC.fisherman, 'the fisherman', [/how to get into the castle/i]);
                        await q.pickUp(ITEM.bell, AT.bell, 'the bell', 1);
                    }
                    const inside = () => me().worldZ <= 4692 && me().worldX < 2780;
                    await go(AT.bell, 'the castle door', 1);
                    for (let i = 0; i < 20 && !inside(); i++) { await sdk.sendUseItem(slot(ITEM.bell)!.slot); await q.listen(inside); await sdk.waitForTicks(3); }   // a maiden has to be close enough to hear
                    if (!inside()) throw new Error(`stuck: nobody answers the bell: ${q.last()}`);
                    await h.chat();
                }
                await go(AT.spiral, 'the spiral stairs', 1); await use(LOC.spiral, 'the spiral stairs', () => me().level === 1);
            }
            await go(AT.fisherKing, 'the Fisher King'); await talk(NPC.fisherKing, 'the Fisher King', [/You don't look too well/i]);
        },
        percival: async () => {
            if (inRealm()) await blow(() => !inRealm());
            if (whistles() < 2) await kit();
            await fetchWhistles();
            const had = whistles();
            await tele('falador'); await go(AT.sacks, 'the sacks', 1);
            await use(LOC.sacks, 'the wriggling sack', () => whistles() < had, [/Come with me, I shall make you a king/i, /Your father wishes/i], undefined, 2);
        },
        grail: async () => {
            if (!inRealm()) {
                if (!near(AT.heads, 60)) await tele('camelot');
                if (!whistles()) { await kit(); await fetchWhistles(); }
                await cross();
            }
            if (me().level === 0) { await go(AT.newSpiral, 'the spiral stairs', 1); await use(LOC.spiral, 'the spiral stairs', () => me().level === 1); }
            if (me().level === 1) { await go(AT.newLadder, 'the ladder', 1); await use(LOC.ladder, 'the ladder', () => me().level === 2); }
            await q.pickUp(ITEM.grail, AT.grail, 'the Holy Grail', 1);
        },
        arthur: async () => {
            if (inRealm()) await blow(() => !inRealm());
            if (!near(AT.arthur, 60)) await tele('camelot');
            await arthur();
        },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
