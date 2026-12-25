import type { Pt } from '../shared/lib';

// What a racer may choose. There is no trading here on purpose: the older, richer bots must not be able to help.
export type Kind = 'steal' | 'fight' | 'mine' | 'chop' | 'food';
export type Job = { kind: Kind; at: Pt; skill?: string; level?: number; npc?: RegExp; loc?: RegExp; store?: Pt; about: string };
const LUMBRIDGE = { x: 3211, z: 3247 }, VARROCK = { x: 3217, z: 3414 }, RIMMINGTON = { x: 2947, z: 3215 };
const ARDOUGNE = { x: 2652, z: 3316 }, steal = (level: number, npc: RegExp, at: Pt, about: string): Job => ({ kind: 'steal', skill: 'Thieving', level, npc, at, about });

// `loc` matches the server's own loc names (loc.pack): every rock is just called "Rocks" in the game.
export const MENU: Record<string, Job> = {
    'steal from men': steal(1, /^(man|woman)$/i, { x: 3223, z: 3240 }, '3 gp each. Getting caught hurts 1.'),
    'steal from warriors': steal(25, /^al-kharid warrior$/i, { x: 3290, z: 3170 }, '18 gp each. Caught: 2 damage. 10 gp toll to get there. The kebab shop is next door.'),
    'steal from guards': steal(40, /^guard$/i, { x: 3211, z: 3463 }, '30 gp each. Caught: 2 damage.'),
    'steal from knights': steal(55, /^knight of ardougne$/i, ARDOUGNE, '50 gp each. Caught: 3 damage. Two ships to get there, 60 gp and several minutes each way. A bank and a baker are close by.'),
    'steal from paladins': steal(70, /^paladin$/i, ARDOUGNE, '80 gp each. Caught: 3 damage. Same town as the knights.'),
    'steal from heroes': steal(80, /^hero$/i, ARDOUGNE, '200 to 300 gp each. Caught: 4 damage. Same town as the knights.'),
    'fight chickens': { kind: 'fight', npc: /^chicken$/i, at: { x: 3228, z: 3297 }, store: LUMBRIDGE, about: 'Safe. Trains combat and health. Feathers sell for almost nothing.' },
    'fight goblins': { kind: 'fight', npc: /^goblin$/i, at: { x: 3247, z: 3245 }, store: LUMBRIDGE, about: 'Easy. Trains combat and health. A few coins now and then.' },
    'fight cows': { kind: 'fight', npc: /^cow$/i, at: { x: 3253, z: 3285 }, store: LUMBRIDGE, about: 'Easy, more experience per kill than chickens. Trains combat and health.' },
    'fight warriors': { kind: 'fight', npc: /^al-kharid warrior$/i, at: { x: 3290, z: 3170 }, about: 'Level 9, hits back, best combat experience here. 10 gp toll. The kebab shop is next door.' },
    'mine copper': { kind: 'mine', skill: 'Mining', level: 1, loc: /^copperrock/, at: { x: 3283, z: 3366 }, store: VARROCK, about: 'About 1 gp each. Only worth it for the levels.' },
    'mine iron': { kind: 'mine', skill: 'Mining', level: 15, loc: /^ironrock/, at: { x: 3285, z: 3368 }, store: VARROCK, about: 'First one sells for about 7 gp.' },
    'mine coal': { kind: 'mine', skill: 'Mining', level: 30, loc: /^coalrock/, at: { x: 3233, z: 3167 }, store: LUMBRIDGE, about: 'First one sells for about 18 gp.' },
    'chop oaks': { kind: 'chop', skill: 'Woodcutting', level: 15, loc: /^oak/, at: { x: 3208, z: 3366 }, store: VARROCK, about: 'First one sells for about 8 gp.' },
    'chop trees': { kind: 'chop', skill: 'Woodcutting', level: 1, loc: /^(tree|deadtree|evergreen)/, at: { x: 3208, z: 3370 }, store: VARROCK, about: 'About 2 gp each. Only worth it for the levels.' },
    'chop willows': { kind: 'chop', skill: 'Woodcutting', level: 30, loc: /^willow/, at: { x: 2966, z: 3194 }, store: RIMMINGTON, about: 'First one sells for about 16 gp.' },
    'chop yews': { kind: 'chop', skill: 'Woodcutting', level: 60, loc: /^yew/, at: { x: 2934, z: 3231 }, store: RIMMINGTON, about: 'Slow, but the first one sells for about 64 gp.' },
    'buy kebabs': { kind: 'food', at: { x: 3272, z: 3182 }, about: '1 gp each, buys up to 20, plus a 10 gp toll. Takes a few minutes. Food is what lets you keep stealing or fighting when hurt.' },
    'buy bread': { kind: 'food', npc: /^baker$/i, at: { x: 2654, z: 3311 }, about: 'Up to 10 loaves at about 12 gp each, in the knights\' and paladins\' town. Each heals 5. 60 gp of ships if you are not already there.' },
};

export type Pick = { job: string; reason: string; diary: string };
const text = (s: unknown, n: number) => String(s ?? '').replace(/[^\x20-\x7e]/g, '').trim().slice(0, n);
export const allowed = (level: (skill: string) => number, coins: number) => Object.keys(MENU).filter(k => { const j = MENU[k]!; return (!j.level || level(j.skill!) >= j.level) && coins >= (j.at.x < 2790 ? 60 : j.at.x < 3268 || j.at.z > 3330 || j.at.x > 3330 ? 0 : j.kind === 'food' ? 15 : 10); });
/** The model's answer, or undefined if it isn't something this racer can do. */
export function clean(raw: any, can: string[]): Pick | undefined {
    if (!raw || !can.includes(raw.job)) return;
    return { job: raw.job, reason: text(raw.reason, 240), diary: text(raw.diary, 240) };
}
