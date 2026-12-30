import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { trollheim } from '../shared/trollheim';

// Troll Stronghold, start to finish (after Death Plateau). The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/troll_stronghold.ts
// Mad Eadgar is let out on the same visit: Eadgar's Ruse needs him at home.
const JOURNAL = 191, SHARK = 385, BOOTS = 3105;
const KEY = { prison: 3135, godric: 3136, eadgar: 3137 };
const NPC = { denulth: 1060, dunstan: 1082, dad: 1125, generals: [1115, 1116, 1117], godricGuard: [1128, 1126], eadgarGuard: [1129, 1127] };
const LOC = { godric: 3767, eadgar: 3765 };
const KIT: [number, number][] = [[563, 3], [556, 20], [555, 1], [995, 200], [SHARK, 18]];
export type Step = 'start' | 'dad' | 'prison' | 'free' | 'tell';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/I can start this quest/i, 'start'], [/rescued Godric/i, 'tell'], [/found my way into the prison/i, 'free'], [/defeated the Troll Champion/i, 'prison'], [/I promised Denulth/i, 'dad']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { at, leg, inside, arena, climb, enter, toCells } = trollheim(bot, sdk, q);
    const pray = async (on: boolean) => { if (sdk.isPrayerActive('protect_from_melee') !== on) { await sdk.sendTogglePrayer('protect_from_melee'); await sdk.waitForTicks(1); } };
    async function kit() {
        if (!q.near({ x: 2726, z: 3491 }, 60)) await q.tele('camelot');
        await q.go({ x: 2726, z: 3491 }, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress(); await q.pack({ x: 2726, z: 3491 }, KIT, [BOOTS]);
        await q.tele('falador');
    }
    async function free(who: string, guard: number[], key: number, door: number) {
        for (let i = 0; i < 20 && !q.held(key); i++) {
            await q.eat(); await leg('cells');
            const drop = sdk.getGroundItems().find(g => g.id === key), n = sdk.getNearbyNpcs().find(n => guard.includes(n.id));
            if (drop) await bot.pickupItem(drop);
            else if (n?.id === guard[0]) await bot.interactNpc(n, /pickpocket/i);
            else if (n && !q.me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => q.held(key), 5_000).catch(() => {});
        }
        if (!q.held(key)) throw new Error(`no key for ${who}: ${q.last()}`);
        await q.use(door, `${who}'s cell`, () => !q.held(key));
        console.log(`${who} is out | hp ${q.me().hp}`);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { if (!q.near({ x: 2896, z: 3529 }, 120)) await q.tele('falador'); await q.go({ x: 2896, z: 3529 }, "Denulth's tent", 2); await q.talk(NPC.denulth, 'Denulth', [/fight with the trolls/i, /anything I can do to help/i, /get Godric back/i]); },
        dad: async () => {
            if (!arena()) await climb(kit, async () => {});
            await pray(true);
            await q.go({ x: 2909, z: 3612 }, 'the middle of the arena', 3);
            const dad = sdk.getNearbyNpcs().find(n => n.id === NPC.dad);
            if (dad && !q.me().combat?.inCombat) { await bot.talkTo(dad); await q.listen(() => false, [/accept your challenge/i]); }
            await q.fight(NPC.dad, 'Dad', () => sdk.getState()!.dialog.isOpen);   // he gives up with a speech
            console.log(`Dad: ${(await q.h.chat([/going now/i])).slice(-200)}`);
            await pray(false);
        },
        prison: async () => {
            await enter(kit);
            if (at().level === 2 && !q.held(KEY.prison)) {
                await pray(true);
                const lying = () => sdk.getGroundItems().find(g => g.id === KEY.prison);
                for (let i = 0; i < 40 && !q.held(KEY.prison); i++) {
                    await q.eat();
                    const n = sdk.getNearbyNpcs().filter(n => NPC.generals.includes(n.id) && n.hp !== 0).sort((a, b) => a.distance - b.distance)[0];
                    if (lying()) await bot.pickupItem(lying()!);
                    else if (!n) await leg('general');
                    else if (!q.me().combat?.inCombat) await bot.attack(n);
                    await sdk.waitForCondition(() => !!lying() || q.held(KEY.prison) || q.me().hp < 55, 5_000).catch(() => {});
                }
                await pray(false);
                if (!q.held(KEY.prison)) throw new Error('no prison key');
            }
            await toCells(kit);
        },
        free: async () => { await toCells(kit); if (!/rescued Mad Eadgar/i.test(await q.journal(JOURNAL))) await free('Eadgar', NPC.eadgarGuard, KEY.eadgar, LOC.eadgar); await free('Godric', NPC.godricGuard, KEY.godric, LOC.godric); },
        tell: async () => { if (inside() || !q.near({ x: 2921, z: 3573 }, 60)) await q.tele('camelot'); await q.go({ x: 2921, z: 3573 }, "Dunstan's smithy", 2); await q.talk(NPC.dunstan, 'Dunstan', []); },
    });
}, { timeout: 90 * 60_000 });
