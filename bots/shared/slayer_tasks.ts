import type { Pt } from './lib';

// Where to do each Slayer task: spawn points from server/content/maps, routes checked against the SDK pathfinder.
export const BANKS = { edgeville: { x: 3094, z: 3491 }, falador: { x: 2946, z: 3368 }, canifis: { x: 3512, z: 3480 }, draynor: { x: 3092, z: 3243 } };
// Slayer gear Turael sells: a mirror shield against stares, earmuffs against screams, a nose peg against the smell.
export const GEAR = { mirror: /^mirror shield$/i, earmuffs: /^earmuffs$/i, peg: /^nose peg$/i };

// `down` is the way in on the surface, `up` the way out below.
export const DUNGEONS = {
    edgeville: { down: { x: 3097, z: 3468 }, up: { x: 3096, z: 9867 }, bank: 'edgeville' },
    taverley: { down: { x: 2884, z: 3397 }, up: { x: 2884, z: 9797 }, bank: 'falador' },
    ice: { down: { x: 3009, z: 3150 }, up: { x: 3009, z: 9550 }, bank: 'falador' },
    fremennik: { down: { x: 2797, z: 3613 }, up: { x: 2808, z: 10002 }, bank: 'falador' },
} as const satisfies Record<string, { down: Pt; up: Pt; bank: keyof typeof BANKS }>;

export type Place = { npc: RegExp; at: Pt; dungeon?: keyof typeof DUNGEONS; gate?: true; bank?: keyof typeof BANKS; boat?: true; gear?: keyof typeof GEAR; morytania?: true; floor?: 1 | 2; hive?: true };

// Keyed by the task name the enchanted gem gives, lowercase. `gate` needs the dusty key, `boat` the 30gp ship to
// Karamja, `gear` something from Turael's shop. `floor: 1` is up the Slayer Tower's stairs.
// `hive` is under the desert: a rope and a Shantay pass each time.
// shortcut: no entry for tasks that need a rope, a quest or other special gear (fire giants, trolls, turoth...). slayer.ts swaps those at Turael, who won't swap his own, so all of his are here.
export const PLACES: Record<string, Place> = {
    // Vannaka
    'hill giants': { npc: /^hill giant$/i, at: { x: 3107, z: 9835 }, dungeon: 'edgeville' },
    'moss giant': { npc: /^moss giant$/i, at: { x: 2549, z: 3408 } },
    'ice giants': { npc: /^ice giant$/i, at: { x: 3057, z: 9568 }, dungeon: 'ice' },
    'ice warriors': { npc: /^ice warrior$/i, at: { x: 3053, z: 9576 }, dungeon: 'ice' },
    'lesser demons': { npc: /^lesser demon$/i, at: { x: 2926, z: 9802 }, dungeon: 'taverley' },
    'blue dragons': { npc: /^(baby )?blue dragon$/i, at: { x: 2904, z: 9802 }, dungeon: 'taverley', gate: true },
    'hellhounds': { npc: /^hellhound$/i, at: { x: 2861, z: 9837 }, dungeon: 'taverley', gate: true },
    'green dragons': { npc: /^green dragon$/i, at: { x: 3098, z: 3821 }, bank: 'edgeville' },
    'ogres': { npc: /^ogre$/i, at: { x: 2500, z: 3092 } },
    'pyrefiends': { npc: /^pyrefiend$/i, at: { x: 2758, z: 10004 }, dungeon: 'fremennik' },
    'jellies': { npc: /^jelly$/i, at: { x: 2703, z: 10025 }, dungeon: 'fremennik' },
    'cockatrice': { npc: /^cockatrice$/i, at: { x: 2791, z: 10036 }, dungeon: 'fremennik', gear: 'mirror' },
    'basilisks': { npc: /^basilisk$/i, at: { x: 2738, z: 10008 }, dungeon: 'fremennik', gear: 'mirror' },
    // Morytania, from any master
    'crawling hands': { npc: /^crawling hand$/i, at: { x: 3420, z: 3551 }, morytania: true },
    'banshees': { npc: /^banshee$/i, at: { x: 3439, z: 3541 }, morytania: true, gear: 'earmuffs' },
    'ghouls': { npc: /^ghoul$/i, at: { x: 3416, z: 3512 }, morytania: true },
    'bloodveld': { npc: /^bloodveld$/i, at: { x: 3417, z: 3563 }, morytania: true, floor: 1 },
    'infernal mages': { npc: /^infernal mage$/i, at: { x: 3440, z: 3562 }, morytania: true, floor: 1 },
    'abyssal demons': { npc: /^abyssal demon$/i, at: { x: 3418, z: 3565 }, morytania: true, floor: 2, gear: 'peg' },
    'aberrant specters': { npc: /^aberrant specter$/i, at: { x: 3426, z: 3541 }, morytania: true, floor: 1, gear: 'peg' },
    // The people of Canifis turn when hit.
    'werewolves': { npc: /^(man|woman|wolfman|wolfwoman)$/i, at: { x: 3494, z: 3484 }, morytania: true },
    // Turael, for swapped tasks
    'kalphite': { npc: /^kalphite worker$/i, at: { x: 3499, z: 9511 }, bank: 'draynor', hive: true },
    // The bigger groups are south of a jungle strip at 2766,3147 that the path map wrongly shows as open.
    'monkeys': { npc: /^monkey$/i, at: { x: 2877, z: 3154 }, boat: true },
    'dogs': { npc: /^guard dog$/i, at: { x: 2624, z: 3321 } },   // Ardougne market; the ones in McGrubor's Wood are behind a locked gate
    'goblins': { npc: /^goblin$/i, at: { x: 2954, z: 3500 } },
    'cave crawlers': { npc: /^cave crawler$/i, at: { x: 2787, z: 9996 }, dungeon: 'fremennik' },
    'zombies': { npc: /^zombie$/i, at: { x: 3146, z: 9892 }, dungeon: 'edgeville' },
    'skeletons': { npc: /^skeleton$/i, at: { x: 3018, z: 3592 }, bank: 'edgeville' },
    'ghosts': { npc: /^ghost$/i, at: { x: 2901, z: 9848 }, dungeon: 'taverley' },
    'bats': { npc: /^giant bat$/i, at: { x: 2914, z: 9828 }, dungeon: 'taverley' },
    'spiders': { npc: /^jungle spider$/i, at: { x: 2673, z: 3088 } },
    'scorpions': { npc: /^scorpion$/i, at: { x: 3298, z: 3299 } },
    'bears': { npc: /^bear$/i, at: { x: 2966, z: 3474 } },
    'wolves': { npc: /^(white |big )?wolf$/i, at: { x: 2839, z: 3506 } },
    'dwarves': { npc: /^dwarf$/i, at: { x: 3018, z: 3456 } },
    'rats': { npc: /^(giant )?rat$/i, at: { x: 3197, z: 3201 } },
    'cows': { npc: /^cow$/i, at: { x: 3033, z: 3305 } },
    'birds': { npc: /^chicken$/i, at: { x: 3015, z: 3287 } },
};

/** The task in the enchanted gem's reply, null when it says there is none. Throws on anything else: never guess. */
export function parseTask(said: string): { name: string; left: number } | null {
    const s = said.replace(/\s+/g, ' ');
    const m = /assigned to kill (.+?); only (\d+) more to go/i.exec(s);
    if (m) return { name: m[1]!.toLowerCase(), left: Number(m[2]) };
    if (/need something new to hunt/i.test(s)) return null;
    throw new Error(`can't read the slayer gem: "${s.slice(0, 200)}"`);
}
