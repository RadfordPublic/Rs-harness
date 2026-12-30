import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Imp Catcher, start to finish. The journal says where it is up to, so it can be stopped and run again; beads are banked on the way home.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/imp_catcher.ts
// Seventeen imps live between south Ardougne and Yanille, more than anywhere else; they teleport about, so walk the whole strip. Each drops each colour 5 times in 128.
const JOURNAL = 7340, MIZGOG = 706, IMP = 708, SHARK = 385;
export const BEADS = [1470, 1472, 1474, 1476];
const RUNES: [number, number][] = [[563, 4], [556, 20], [557, 2]];
const AT = { seers: { x: 2726, z: 3491 }, tower: { x: 3104, z: 3162 } };
export const ROUND = [{ x: 2630, z: 3240 }, { x: 2629, z: 3222 }, { x: 2631, z: 3208 }, { x: 2622, z: 3180 }, { x: 2618, z: 3150 }, { x: 2621, z: 3132 }, { x: 2607, z: 3132 }, { x: 2597, z: 3122 }, { x: 2619, z: 3118 }, { x: 2630, z: 3139 }];

export type Step = 'start' | 'beads';
export function readJournal(text: string): Step | 'done' {
    const step = ([[/QUEST COMPLETE/i, 'done'], [/I can start this quest/i, 'start'], [/I have spoken to/i, 'beads']] as [RegExp, Step | 'done'][]).find(([line]) => line.test(text));
    if (!step) throw new Error(`the journal says something new: ${text.slice(-400)}`);
    return step[1];
}

if (import.meta.main) await runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), missing = () => BEADS.filter(id => !q.held(id));
    async function kit() { if (!q.near(AT.seers, 60)) await q.tele('camelot'); await q.go(AT.seers, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress(); await q.pack(AT.seers, [...RUNES, [995, 500], [SHARK, 8]], BEADS); }
    async function mizgog(answers: RegExp[]) {
        await q.tele('lumbridge'); await q.go(AT.tower, "the Wizards' Tower", 2);
        for (let i = 0; i < 4 && q.me().level < 2; i++) await q.h.climb('up');
        await q.talk(MIZGOG, 'Mizgog', answers); await q.listen(() => false, answers);
        await bot.closeInterface(); await q.tele('camelot');
    }
    async function hunt() {
        for (let i = 0, kills = 0; i < 4000 && missing().length; i++) {
            await q.eat();
            const bead = sdk.getGroundItems().filter(g => missing().includes(g.id) && g.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            const imp = sdk.getNearbyNpcs().filter(n => n.id === IMP && n.hp !== 0 && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
            if (bead) { if ((await bot.pickupItem(bead)).success) console.log(`picked up ${bead.name}, still missing ${missing().length}`); }
            else if (imp) { if (!q.me().combat?.inCombat) await bot.attack(imp); await sdk.waitForCondition(() => !sdk.getNearbyNpcs().some(n => n.index === imp.index && n.hp !== 0), 8_000).then(() => { if (++kills % 10 === 0) console.log(`${kills} imps, missing ${missing().length} beads, hp ${q.me().hp}`); }).catch(() => {}); await sdk.waitForTicks(1); }
            else await q.go(ROUND[i % ROUND.length]!, 'the imp round', 3);
        }
        if (missing().length) throw new Error(`no bead ${missing().join(', ')}`);
        await q.tele('camelot');
    }
    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await kit(); await mizgog([/^give me a quest!$/i, /quest please/i]); },
        beads: async () => { if (missing().length) { await kit(); if (missing().length) { await hunt(); await kit(); } } await mizgog([]); },
    });
}, { timeout: 180 * 60_000 });
