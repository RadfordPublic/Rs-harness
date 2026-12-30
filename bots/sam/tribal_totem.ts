import { runScript } from '../../sdk/runner';
import { questing } from '../shared/quest';
import { DOCKS, sail } from '../shared/ship';

// Tribal Totem, start to finish. The journal says where it is up to, so it can be stopped and run again.
//   . bots/shared/busy.sh; export STEP=go; bun --env-file=bots/sam/bot.env bots/sam/tribal_totem.ts
// Needs thieving 21, to spot the trap on Handelmort's stairs.
const JOURNAL = 7381;
const ITEM = { shark: 385, air: 556, law: 563, coins: 995, totem: 1857, label: 1858 };
const NPC = { rpdt: 843, cromperty: 844, kangai: 846 };
const LOC = { safeDoor: 2705, labelled: 2707, crate: 2708, chest: 2709, openChest: 2710, stairs: 2711 };
const DOOR = { window: 716, less: [764, 766, 768, 770], more: [765, 767, 769, 771], confirm: 774 };
const AT = { seers: { x: 2724, z: 3493 }, kangai: { x: 2791, z: 3183 }, depot: { x: 2649, z: 3272 }, cromperty: { x: 2682, z: 3325 }, safeDoor: { x: 2635, z: 3323 }, stairs: { x: 2632, z: 3325 }, chest: { x: 2637, z: 3324 } };

/** The buttons that turn four letters, all starting on A, to `word`: whichever way round is shorter. */
export function turns(word: string): number[] {
    return [...word].flatMap((c, i) => { const n = c.charCodeAt(0) - 65; return n <= 13 ? Array(n).fill(DOOR.more[i]!) : Array(26 - n).fill(DOOR.less[i]!); });
}

export type Step = 'start' | 'label' | 'deliver' | 'teleport' | 'door' | 'totem' | 'finish';
/** What is done stays in the journal, so the furthest line decides. */
export function readJournal(text: string): Step | 'done' {
    const steps: [RegExp, Step | 'done'][] = [
        [/QUEST COMPLETE/, 'done'], [/take the tribal totem back/i, 'finish'], [/find the Tribal Totem and return it/i, 'totem'], [/find the combination/i, 'door'], [/get Wizard Cromperty to teleport/i, 'teleport'],
        [/men to deliver the crate/i, 'deliver'], [/need to get into Lord Handelmort/i, 'label'], [/I can start this quest/i, 'start'],
    ];
    const found = steps.find(([line]) => line.test(text));
    if (!found) throw new Error(`the journal says something new: ${text.slice(0, 400)}`);
    return found[1];
}

const main = () => runScript(async ({ bot, sdk }) => {
    const q = questing(bot, sdk), { h, me, near, held, go, use, talk, tele } = q;
    const inBrimhaven = () => me().worldX > 2690 && me().worldX < 2830 && me().worldZ < 3240 && me().worldZ > 3140;
    const kangai = async (answers: RegExp[] = []) => {
        if (!inBrimhaven()) { await go(DOCKS.ardougne, 'the Ardougne dock', 3); await sail(bot, sdk, DOCKS.ardougne); }
        await go(AT.kangai, 'Kangai Mau'); await talk(NPC.kangai, 'Kangai Mau', answers);
    };
    const ardougne = async () => { if (inBrimhaven()) { await go(DOCKS.brimhaven, 'the Brimhaven dock', 3); await sail(bot, sdk, DOCKS.brimhaven); } };
    /** Cromperty's teleport is the only way in. */
    const enter = async () => {
        const inside = () => me().level > 0 || near({ x: 2636, z: 3322 }, 5);
        if (inside()) return;
        await go(AT.cromperty, 'Wizard Cromperty'); await talk(NPC.cromperty, 'Wizard Cromperty', [/what have you invented/i, /Can I be teleported/i, /Teleport me!/i]);
        await q.listen(inside, [/Teleport me!/i]); await sdk.waitForCondition(inside, 8_000).catch(() => {});
        if (!inside()) throw new Error(`stuck: not in the mansion but at ${h.pos()}: ${q.last()}`);
    };

    await q.follow<Step>(async () => readJournal(await q.journal(JOURNAL)), {
        start: async () => {
            if (!near(AT.seers, 60)) await tele('camelot');
            await q.pack(AT.seers, [[ITEM.coins, 300], [ITEM.law, 3], [ITEM.air, 15], [ITEM.shark, 6]]);
            await kangai([/I'm in search of adventure/i, /doing in Brimhaven/i, /Tell me of this mission/i, /I will get it back/i]);
        },
        label: async () => {
            await ardougne(); await go(AT.depot, 'the RPDT depot', 1);
            if (!held(ITEM.label)) await use(LOC.labelled, 'the crate for Handelmort', () => held(ITEM.label), [], undefined, 2);
            await use(LOC.crate, "the wizards' crate", () => !held(ITEM.label), [], ITEM.label);
        },
        deliver: async () => { await go(AT.depot, 'the RPDT men'); await talk(NPC.rpdt, 'an RPDT man', [/when are you going to deliver/i]); },
        teleport: enter,
        door: async () => {
            await enter(); await go(AT.safeDoor, 'the security door', 2);
            const open = () => { const i = sdk.getState()!.interface; return i.isOpen && i.interfaceId === DOOR.window; };
            await use(LOC.safeDoor, 'the security door', open);
            for (const button of turns('KURT')) { await sdk.sendClickComponent(button); await sdk.waitForTicks(1); }
            await sdk.sendClickComponent(DOOR.confirm); await sdk.waitForTicks(2); console.log(`the door: ${q.last()}`);
        },
        totem: async () => {
            await enter();
            if (me().level === 0) {
                await go(AT.stairs, 'the stairs', 1);
                let spotted = false;
                for (let i = 0; i < 4 && !spotted; i++) {
                    const s = (await sdk.scanNearbyLocs(8)).find(l => l.id === LOC.stairs);
                    if (s) await sdk.sendInteractLoc(s.x, s.z, s.id, 2);
                    await sdk.waitForCondition(s => s.dialog.isOpen, 6_000).catch(() => {});
                    spotted = /trap in these stairs/i.test((await h.chat()).replace(/[|\s]+/g, ' '));
                }
                if (!spotted) throw new Error(`the trap on the stairs was not found: ${q.last()}`);
                await use(LOC.stairs, 'the stairs', () => me().level === 1);
            }
            await go(AT.chest, 'the chest', 1);
            for (let i = 0; i < 6 && !held(ITEM.totem); i++) {
                const c = (await sdk.scanNearbyLocs(5)).find(l => l.id === LOC.chest || l.id === LOC.openChest);
                if (c) await sdk.sendInteractLoc(c.x, c.z, c.id, 1);
                await sdk.waitForCondition(s => s.dialog.isOpen || held(ITEM.totem), 3_000).catch(() => {}); await h.chat();
            }
            if (!held(ITEM.totem)) throw new Error(`no totem: ${q.last()}`);
        },
        finish: async () => { if (!inBrimhaven()) await tele('camelot'); await kangai(); },
    });
}, { timeout: 40 * 60_000 });

if (import.meta.main) await main();
