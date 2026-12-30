import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Fight Arena, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/fight_arena.ts
// Killing General Khazard is optional and pays nothing extra, so he teleports out once the Servils are free.
const JOURNAL = 7358;
const ITEM = { helmet: 74, mail: 75, keys: 76, brew: 77, shark: 385, air: 556, law: 563, coins: 995 };
const NPC = { drunk: 254, barman: 259, hengrad: 263, lady: 264, jeremy: 266, bouncer: 269, ogre: 270, scorpion: 271 };
const LOC = { shut: 75, open: 76, cell: 80, door: 81 };
const AT = { seers: { x: 2724, z: 3493 }, lady: { x: 2566, z: 3198 }, chest: { x: 2613, z: 3188 }, drunk: { x: 2615, z: 3142 }, bar: { x: 2566, z: 3141 }, cell: { x: 2618, z: 3167 } };
const ARMOUR = [ITEM.helmet, ITEM.mail];

export type Step = 'start' | 'armour' | 'guard' | 'brew' | 'cell' | 'ogre' | 'jeremy' | 'jail' | 'bouncer' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/Lady Servil the good news/i, 'finish'], [/wants to kill me himself/i, 'jeremy'], [/me to fight his pet/i, 'bouncer'], [/have to fight in the Arena/i, 'jail'],
        [/I should talk to Jeremy/i, 'jeremy'], [/I need to protect Jeremy/i, 'ogre'], [/Now I've got the keys/i, 'cell'], [/really likes Khali Brew/i, 'brew'], [/Luckily I found some/i, 'guard'],
        [/try to find her family/i, 'armour'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, near, held, slot, go, use, talk, tele } = q;
    const worn = (id: number) => sdk.getEquipment().some(e => e.id === id);
    const has = (id: number) => held(id) || worn(id);
    const sees = (id: number) => sdk.getNearbyNpcs().some(n => n.id === id && n.hp !== 0 && n.reachable !== false);   // one of each sits in a cage
    async function disguise() {
        if (!ARMOUR.every(has)) {
            await door(false);
            await go(AT.chest, 'the armour chest', 1);
            if (!(await sdk.scanNearbyLocs(4)).some(l => l.id === LOC.open)) { const c = (await sdk.scanNearbyLocs(4)).find(l => l.id === LOC.shut); if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1); await sdk.waitForTicks(3); }
            await use(LOC.open, 'the armour chest', () => ARMOUR.every(has));
        }
        for (const id of ARMOUR) if (!worn(id)) await bot.equipItem(slot(id)!);
        if (!ARMOUR.every(worn)) throw new Error('the guard uniform will not go on');
    }
    /** The pathfinder does not know the arena's two outer doors: north by the cells, west by the bar. */
    const inside = () => me().worldX >= 2585 && me().worldX <= 2620 && me().worldZ >= 3136 && me().worldZ <= 3171;
    async function door(goIn: boolean) {
        if (inside() === goIn) return;
        const west = !goIn || me().worldX < 2600;
        await go(west ? { x: goIn ? 2584 : 2585, z: 3141 } : { x: 2617, z: 3172 }, 'the arena door', 0); await use(LOC.door, 'the arena door', () => inside() === goIn);
    }
    const drunk = async () => { await disguise(); await door(true); await go(AT.drunk, 'the drunk guard'); await talk(NPC.drunk, 'the drunk guard'); };
    /** His own armour back on: the uniform is only needed to get in. */
    async function rearm() { for (const i of sdk.getInventory().filter(i => /helm|platebody|chainbody/i.test(i.name) && !ARMOUR.includes(i.id))) await bot.equipItem(i); }
    async function supplies() {
        if (!near(AT.seers, 40)) await tele('camelot');
        await q.pack(AT.seers, [[ITEM.coins, 100], [ITEM.law, 3], [ITEM.air, 20], [ITEM.shark, 16]]);
    }
    /** Once he has been thrown in the arena, either outer door leads straight back into it. */
    const fighting = () => me().worldX >= 2583 && me().worldX <= 2606 && me().worldZ >= 3152 && me().worldZ <= 3171;
    async function arena() {
        if (fighting()) return;
        await supplies(); await go({ x: 2617, z: 3172 }, 'the arena door', 0); await use(LOC.door, 'the arena door', fighting); await sdk.waitForTicks(8);
    }
    /** Bouncer comes out the moment the scorpion drops, and Khazard himself after Bouncer: no time to read, so out he goes. */
    const bouncer = async () => { await arena(); await round(NPC.bouncer, 'Bouncer'); await tele('camelot'); };
    /** Only Jeremy gets the next beast let out. */
    const jeremy = async () => { await go({ x: 2602, z: 3155 }, 'Jeremy', 2); await talk(NPC.jeremy, 'Jeremy'); };
    /** One round in the arena. Winning always starts someone talking, and what follows is a scene that moves him. */
    async function round(id: number, what: string) {
        await rearm();
        await sdk.waitForCondition(() => sees(id), 15_000).catch(() => {});
        if (!sees(id)) { await jeremy(); await sdk.waitForCondition(() => sees(id), 15_000).catch(() => {}); }
        await q.listen(() => sees(id));
        await q.fight(id, what, () => sdk.getState()!.dialog.isOpen);
        await q.listen(() => false); await sdk.waitForTicks(10);
    }
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            await supplies();
            await go(AT.lady, 'Lady Servil'); await talk(NPC.lady, 'Lady Servil', [/Can I help you/i]);
        },
        armour: disguise,
        guard: drunk,
        brew: async () => {
            if (!held(ITEM.brew)) { await door(false); await go(AT.bar, 'the bar'); await talk(NPC.barman, 'the barman', [/Khali brew please/i]); }
            await drunk();
        },
        cell: async () => {
            if (!held(ITEM.keys)) await drunk();
            await disguise(); await door(true);
            await go(AT.cell, "Jeremy's cell", 1);
            await use(LOC.cell, "Jeremy's cell", () => !near(AT.cell, 8), [], ITEM.keys);   // the scene ends in the arena
        },
        ogre: async () => { await arena(); await round(NPC.ogre, 'the ogre'); },
        jeremy: async () => { await arena(); await jeremy(); await sdk.waitForTicks(15);
            if (sdk.getNearbyNpcs().some(n => /^general khazard$/i.test(n.name) && n.distance < 6)) await tele('camelot');   // the Servils are free, and he need not die
        },
        jail: async () => {
            if (sdk.getNearbyNpcs().some(n => n.id === NPC.hengrad && n.distance < 5)) { await talk(NPC.hengrad, 'Hengrad'); await sdk.waitForTicks(25); await q.listen(() => sees(NPC.scorpion)); }
            else await arena();
            await round(NPC.scorpion, 'the scorpion'); await bouncer();
        },
        bouncer,
        finish: async () => { if (!near(AT.lady, 15)) { await tele('camelot'); await go(AT.lady, 'Lady Servil'); } await talk(NPC.lady, 'Lady Servil'); },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
