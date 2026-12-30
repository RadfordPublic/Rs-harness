import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';

// Tree Gnome Village, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/tree_gnome.ts
const JOURNAL = 7380;
const ITEM = { logs: 1511, orb: 587, orbs: 588, amulet: 589, shark: 385, coins: 995 };
const NPC = { bolren: 469, montai: 470, warlord: 477 };
const LOC = { ballista: 2181, chestOpen: 2182, chest: 2183, door: 2184, wall: 2185, railing: 2186, ladderUp: 1747, ladderDown: 1746 };
const AT = {
    bank: { x: 2655, z: 3283 }, railing: { x: 2515, z: 3160 }, bolren: { x: 2541, z: 3170 }, montai: { x: 2523, z: 3209 }, ballista: { x: 2508, z: 3208 },
    wall: { x: 2509, z: 3252 }, ladder: { x: 2503, z: 3253 }, chest: { x: 2506, z: 3258 }, door: { x: 2502, z: 3251 }, warlord: { x: 2457, z: 3303 },
};
const COORDINATES = ['0004', '0003', '0005'];   // height, x, y: what the three trackers know between them

export type Step = 'start' | 'montai' | 'logs' | 'ask' | 'ballista' | 'orb' | 'return' | 'warlord' | 'finish';
/** The last line of the journal is the one that counts: the earlier ones stay, struck through. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/I should return them now to King Bolren/i, 'finish'], [/retrieve the two remaining orbs/i, 'warlord'], [/return the orb to King Bolren/i, 'return'],
        [/With the Khazard stronghold exposed/i, 'orb'], [/head into the Battlefield/i, 'ballista'], [/speak to Montai again/i, 'ask'], [/bring Montai logs/i, 'logs'],
        [/Commander Montai, North of the maze/i, 'montai'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

/** The ground floor: a wide hall behind the crumbled wall, and a narrow bit south of it down to the front door. */
export const inStronghold = (p: { x: number; z: number }) => p.x >= 2500 && p.x <= 2511 && p.z <= 3259 && (p.z >= 3254 || (p.x <= 2504 && p.z >= 3251));

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { me, held, go, use, talk } = q;
    const inside = () => me().level > 0 || inStronghold({ x: me().worldX, z: me().worldZ });
    const bolren = async (answers: RegExp[] = []) => {
        if (!sdk.getNearbyNpcs().some(n => n.id === NPC.bolren && n.reachable)) {   // the village is hedged in: the way in is through the fence
            await go(AT.railing, 'the loose railing', 1);
            await use(LOC.railing, 'the loose railing', () => me().worldZ > AT.railing.z);
        }
        await go(AT.bolren, 'King Bolren', 3); await talk(NPC.bolren, 'King Bolren', answers);
    };
    const montai = async (answers: RegExp[] = []) => { await go(AT.montai, 'Commander Montai'); await talk(NPC.montai, 'Commander Montai', answers); };
    async function supplies() {
        await go(AT.bank, 'the bank', 3); await q.strip(); await bot.closeBank(); await q.dress();
        await q.pack(AT.bank, [[ITEM.logs, 6], [ITEM.shark, 14]]);
    }
    async function outside() {
        if (!inside()) return;
        if (me().level > 0) { await go(AT.ladder, 'the ladder', 1); await use(LOC.ladderDown, 'the ladder', () => me().level === 0); }
        await go(AT.door, 'the door', 1); await use(LOC.door, 'the door', () => me().worldZ < 3251);
    }

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => { await supplies(); await bolren([/Can I help at all/i, /I would be glad to help/i]); },
        montai: () => montai([/I'll gather some wood/i]),
        logs: () => montai(),
        ask: () => montai([/I'll try my best/i]),
        ballista: async () => {
            await go(AT.ballista, 'the ballista', 2);
            const l = (await sdk.scanNearbyLocs(12)).find(l => l.id === LOC.ballista);
            if (!l) throw new Error('no ballista');
            await sdk.sendInteractLoc(l.x, l.z, l.id, 2);
            for (let i = 0, quiet = 0; i < 60 && quiet < 12; i++) {
                const d = sdk.getState()!.dialog;
                if (d.isOpen && !d.isWaiting) {
                    quiet = 0;
                    const menu = d.options.length > 2, pick = menu ? d.options.find(o => o.text === COORDINATES[0]) : d.options[0];
                    if (menu && !pick) throw new Error(`unexpected menu: ${d.options.map(o => o.text)}`);
                    await sdk.sendClickDialog(pick?.index ?? 0);
                    if (menu) COORDINATES.push(COORDINATES.shift()!);   // height, x, y, and round again on another try
                } else quiet++;
                await sdk.waitForTicks(1);
            }
        },
        orb: async () => {
            if (!inside()) { await go(AT.wall, 'the crumbled wall', 1); await use(LOC.wall, 'the crumbled wall', inside); await sdk.waitForTicks(3); }
            await q.eat();
            if (me().level === 0) { await go(AT.ladder, 'the ladder', 1); await use(LOC.ladderUp, 'the ladder', () => me().level > 0); }
            await go(AT.chest, 'the chest', 1);
            const open = async () => (await sdk.scanNearbyLocs(6)).some(l => l.id === LOC.chestOpen);
            for (let i = 0; i < 6 && !held(ITEM.orb); i++) {
                await q.eat();
                if (await open()) await use(LOC.chestOpen, 'the chest', () => held(ITEM.orb));
                else { await sdk.sendInteractLoc(2506, 3259, LOC.chest, 1); await sdk.waitForTicks(4); }
            }
            if (!held(ITEM.orb)) throw new Error(`no orb in the chest: ${q.last()}`);
            await outside();
        },
        return: async () => { await outside(); await bolren([/I will find the warlord/i]); },
        warlord: async () => {
            await go(AT.warlord, 'the Khazard warlord', 6);
            await q.fight(NPC.warlord, 'the Khazard warlord', () => held(ITEM.orbs));
        },
        finish: async () => {
            await bolren();
            await sdk.waitForCondition(s => s.dialog.isOpen, 20_000).catch(() => {});   // the gnomes' chant
            await q.listen(() => held(ITEM.amulet));
            await go({ x: 2515, z: 3161 }, 'the way out', 1); await use(LOC.railing, 'the loose railing', () => me().worldZ <= AT.railing.z);
        },
    });
}, { timeout: 60 * 60_000 });

if (import.meta.main) await main();
