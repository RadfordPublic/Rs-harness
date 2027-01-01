import { readFileSync } from 'fs';
import type { NearbyNpc } from '../../sdk/types';
import { runScript } from '../../sdk/runner';
import { isTileWalkable } from '../../sdk/pathfinding';
import { Spells } from '../../sdk/spells';
import { helpers, type Pt } from '../shared/lib';
import { morytania } from '../shared/morytania';
import { questing } from '../shared/quest';
import { play, puzzleBoard } from '../shared/puzzle';
import { updateProgress } from '../shared/progress';
import { forfeit, inRing, LOBBY, startDuel } from '../shared/duel';
import { DOCKS, sail } from '../shared/ship';
import { recordTrip } from '../shared/trip';
import { ARANDAR, elves } from './regicide_quest';
import { passing } from './underground_pass';
import { AT as OGRES, ogreCity, where } from './watchtower';

// Sam's hard clue scroll, one step at a time.
//   . bots/shared/busy.sh; STEP=status bun --env-file=bots/sam/bot.env bots/sam/clue.ts
//   status  what is held and what to do next (opens the nearest bank, takes nothing)
//   tools   spade, sextant, watch and chart; all of them end up in the bank
//   drill   the Wilderness walk with the clue and the tools banked. TO=near: only past the web. TO=far: to the spot. CLUE=<id>: whose spot
//   dig     the real thing: dig, kill the wizard, dig again, back out by the lever
//   talk    a clue that wants somebody talked to, with the puzzle box he hands out (needs shared/puzzle_client.ts as the game client)
//   search  a map clue whose cross is on a crate
//   open    open the casket at a bank and say what the next clue is
// Whatever the step, a sam left in the Wilderness or among the ogres by a crash is only brought home and banked.
// Clues are told apart by item id, as every one is called "Clue scroll". A clue not in DIGS, TALKS or SEARCHES needs a row (or a new kind of step) first.
// A death out there loses the clue for good, so no dragon gear or whip goes, and he turns back early.

export const SPADE = 952, SEXTANT = 2574, WATCH = 2575, CHART = 2576, TOOLS = [SPADE, SEXTANT, WATCH, CHART];
const PROFESSOR = 488, MURPHY = 463, KOJO = 223, ZAMORAK_WIZARD = 1007, SARADOMIN_WIZARD = 1264;
/** `tools`: what the dig needs besides the clue. Without a `guardian` the casket is simply there. `shield`: against the Zamorak wizard's spells, or the Saradomin wizard's poisoned dagger (he only casts then, without poison).
 *  `tele`: an ordinary spot, on foot from that teleport. `isle`: Cairn Isle, by ship and over the rocks. `jungle`: the Kharazi, by ship and through the undergrowth (after Legends' Quest). `sewer`: the giants' cave under Varrock, from that teleport. `stand`: where to dig when the spot itself is blocked. Without any of those it's the island behind the ogre city (the Watchtower quest, see watchtower.ts), and the way home is a teleport. */
/** What lies between the teleport and the spot, see `ways`. */
export type Way = 'swamp' | 'west ardougne' | 'log' | 'shipyard' | 'toban' | 'desert' | 'volcano' | 'elves';
export type Dig = Pt & { tools: number[]; guardian?: number; casket: number; shield: 'protect_from_magic' | 'protect_from_melee'; route?: Pt[]; tele?: keyof typeof TELES; isle?: true; jungle?: true; sewer?: true; duel?: true; stand?: Pt; climb?: Climb; way?: Way };
/** Stairs or a ladder on the way: walk to `at`, then up or down `floors` of them (1). */
export type Climb = { at: Pt; dir: 'up' | 'down'; name?: RegExp; floors?: number };
/** `rune`: what each takes besides a law and three air. */
export const TELES = {
    lumbridge: { spell: Spells.LUMBRIDGE_TELEPORT, rune: /^earth rune$/i, x: 3222, z: 3218 },
    varrock: { spell: Spells.VARROCK_TELEPORT, rune: /^fire rune$/i, x: 3213, z: 3424 },
    falador: { spell: Spells.FALADOR_TELEPORT, rune: /^water rune$/i, x: 2965, z: 3380 },
    camelot: { spell: Spells.CAMELOT_TELEPORT, rune: /^air rune$/i, x: 2757, z: 3478 },   // air only, five of them
    trollheim: { spell: 7455, rune: /^fire rune$/i, x: 2890, z: 3679 },   // two laws and two fire, after Eadgar's Ruse
};
const pts = (...a: [number, number][]) => a.map(([x, z]) => ({ x, z }));
const SPIDERS = pts([3158, 3952], [3187, 3945], [3212, 3944], [3245, 3930], [3229, 3904], [3220, 3903], [3205, 3888], [3190, 3885], [3170, 3885]);
/** `route` starts north of the web and ends beside the spot. It keeps away from the hellhounds' spawns; one long walk wouldn't. */
export const DIGS: Record<number, Dig> = {
    3558: { x: 3285, z: 3942, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 3559, shield: 'protect_from_magic', route: pts([3158, 3952], [3187, 3945], [3212, 3944], [3245, 3930], [3284, 3920], [3277, 3928], [3277, 3939], [3285, 3942]) },
    3546: { ...OGRES.spot, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3547, shield: 'protect_from_melee' },
    2733: { x: 3140, z: 3804, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2734, shield: 'protect_from_magic', route: [...SPIDERS, ...pts([3167, 3875], [3156, 3846], [3153, 3820], [3140, 3804])] },   // level 36, among moss giants
    // Level 56, the far north-west among ice warriors and giants: past the Mage Arena on its north side, then well south of the pirates' hut.
    2725: { x: 2987, z: 3963, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2726, shield: 'protect_from_magic', route: pts([3158, 3952], [3129, 3957], [3089, 3959], [3068, 3943], [3049, 3931], [3029, 3921], [3016, 3911], [2989, 3911], [2982, 3920], [2982, 3943], [2987, 3963]) },
    2727: { x: 3159, z: 3959, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2728, shield: 'protect_from_magic', route: pts([3158, 3952], [3159, 3959]) },   // level 55, just north of the web
    3530: { x: 2763, z: 2974, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3531, shield: 'protect_from_melee', isle: true },
    3532: { x: 2775, z: 2891, tools: [...TOOLS, 975, 1359], guardian: SARADOMIN_WIZARD, casket: 3531, shield: 'protect_from_melee', jungle: true },   // the game hands out the casket of 3530 here
    3534: { x: 2838, z: 2914, tools: [...TOOLS, 975, 1359], guardian: SARADOMIN_WIZARD, casket: 3535, shield: 'protect_from_melee', jungle: true },   // with a machete and an axe; Radimus's map too until Legends' Quest is done, which Sam has
    2745: { x: 3055, z: 3696, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2746, shield: 'protect_from_magic', tele: 'falador' },   // Wilderness level 23, east of the bandits
    3556: { x: 3094, z: 3764, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 3557, shield: 'protect_from_magic', tele: 'varrock' },   // level 31, by the hobgoblins north of Edgeville
    2743: { x: 3168, z: 3677, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2744, shield: 'protect_from_magic', tele: 'varrock' },   // level 20, the graveyard with the zombies
    2790: { x: 3161, z: 9905, stand: { x: 3160, z: 9905 }, tools: [SPADE], casket: 2791, shield: 'protect_from_melee', tele: 'varrock', sewer: true },   // the moss giants' cauldron
    2723: { x: 3058, z: 3884, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2724, shield: 'protect_from_magic', tele: 'falador' },   // level 46, by the Lava Maze, with lesser demons on the way
    2731: { x: 3290, z: 3889, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2732, shield: 'protect_from_magic', tele: 'varrock' },   // level 47, the Demonic Ruins: greater demons
    2735: { x: 2946, z: 3819, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2736, shield: 'protect_from_magic', tele: 'falador' },   // level 38, the west edge
    2737: { x: 3013, z: 3846, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2738, shield: 'protect_from_magic', tele: 'falador' },   // level 41, the pen by the King Black Dragon ladder: lesser demons
    2741: { x: 3244, z: 3792, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2742, shield: 'protect_from_magic', tele: 'varrock' },   // level 35, north of the Bone Yard
    2747: { x: 3311, z: 3769, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2748, shield: 'protect_from_magic', tele: 'varrock' },   // level 32, the east
    2739: { x: 3039, z: 3960, tools: TOOLS, guardian: ZAMORAK_WIZARD, casket: 2740, shield: 'protect_from_magic', route: pts([3158, 3952], [3129, 3957], [3089, 3959], [3039, 3960]) },   // level 56, behind the pirates' hut
    3536: { x: 2950, z: 2902, tools: [...TOOLS, 975, 1359], guardian: SARADOMIN_WIZARD, casket: 3537, shield: 'protect_from_melee', jungle: true },
    2776: { x: 3191, z: 9825, stand: { x: 3191, z: 9826 }, tools: [SPADE], casket: 2777, shield: 'protect_from_melee', tele: 'varrock', climb: { at: { x: 3187, z: 3432 }, dir: 'down' } },   // by the gate under Varrock's west bank
    3544: { x: 3441, z: 3419, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3545, shield: 'protect_from_melee', tele: 'varrock', way: 'swamp' },   // Mort Myre, under the river by the mausoleum
    3542: { x: 3440, z: 3341, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3543, shield: 'protect_from_melee', tele: 'varrock', way: 'swamp' },   // the nature grotto's island
    3526: { x: 2892, z: 3675, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3527, shield: 'protect_from_melee', tele: 'trollheim' },   // beside where the teleport lands
    3528: { x: 2853, z: 3690, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3529, shield: 'protect_from_melee', tele: 'trollheim' },   // outside the Troll Stronghold: mountain trolls
    3538: { x: 2961, z: 3024, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3539, shield: 'protect_from_melee', tele: 'camelot', way: 'shipyard' },   // the Karamja shipyard
    3540: { x: 2924, z: 2963, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3541, shield: 'protect_from_melee', tele: 'camelot', way: 'log' },   // the jungle east of Shilo Village
    3548: { x: 2581, z: 3030, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3549, shield: 'protect_from_melee', tele: 'camelot', way: 'toban' },   // Toban's island
    3552: { x: 3168, z: 3041, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3553, shield: 'protect_from_melee', tele: 'lumbridge', way: 'desert' },   // by the Bedabin camp
    3522: { x: 2488, z: 3308, tools: [SPADE], casket: 3523, shield: 'protect_from_melee', tele: 'camelot', way: 'west ardougne' },
    3580: { x: 2832, z: 9586, tools: [SPADE], casket: 3581, shield: 'protect_from_melee', tele: 'falador', way: 'volcano' },   // the red spiders under Karamja's volcano
    3560: { x: 2209, z: 3161, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3561, shield: 'protect_from_melee', tele: 'camelot', way: 'elves' },   // both in the elf forest, behind a spring trap
    3562: { x: 2181, z: 3206, tools: TOOLS, guardian: SARADOMIN_WIZARD, casket: 3563, shield: 'protect_from_melee', tele: 'camelot', way: 'elves' },
    // Inside a Duel Arena ring, so only during a duel: samherb runs shared/duel.ts with MATE=sam at the same time.
    3554: { x: 3374, z: 3250, tools: TOOLS, casket: 3555, shield: 'protect_from_melee', duel: true },
    2774: { x: 3089, z: 3468, stand: { x: 3089, z: 3469 }, tools: [SPADE], casket: 2775, shield: 'protect_from_melee', tele: 'varrock' },   // the ruin by Edgeville, clear of its nettles
    2783: { x: 2599, z: 3267, tools: [SPADE], casket: 2784, shield: 'protect_from_melee', tele: 'camelot' },   // Ardougne zoo
    2786: { x: 3174, z: 3663, tools: [SPADE], casket: 2787, shield: 'protect_from_melee', tele: 'varrock' },   // level 18, the graveyard with the zombies
    3520: { x: 2616, z: 3077, tools: [SPADE], casket: 3521, shield: 'protect_from_melee', tele: 'camelot' },   // Yanille
    2780: { x: 3085, z: 3255, tools: [SPADE], casket: 2781, shield: 'protect_from_melee', tele: 'lumbridge' },   // under the window of Aggie's house
    // Wilderness level 46, among giant spiders: nobody guards it. Round by the gate at 3224,3904, as the hellhounds are in between.
    2788: { x: 3170, z: 3885, tools: [SPADE], casket: 2789, shield: 'protect_from_melee', route: SPIDERS },
};
/** Trollheim, as far north as the Wilderness but outside it. */
export const onTroll = (p: Pt) => p.x < 2930 && p.z > 3640 && p.z < 3720;
/** The elf lands, behind the Arandar gate. */
export const onElves = (p: Pt) => p.x >= 2160 && p.x < 2392 && p.z >= 3100 && p.z < 3334;
/** The Wilderness on foot from Falador or Varrock, no lever. Teleports only work up to level 20 (z 3679), so from further north he walks south first. */
export const lowWild = (p: Pt) => p.z >= 3528 && !onTroll(p) && (p.x < 3110 && p.z < 3900 || p.x > 3140 && p.z < 3720 || p.x >= 3200 && p.z < 3880 || p.x >= 3260 && p.z < 3895);
export const teleSpot = (p: Pt): Pt => ({ x: p.x < 3110 ? 3048 : 3168, z: 3640 });
export const LOG = { west: { x: 2906, z: 3049 }, east: { x: 2911, z: 3049 } }, YARD_GATE: Pt = { x: 2943, z: 3041 }, IN_SHIPYARD: Pt = { x: 2946, z: 3041 }, TOBAN = { cave: { x: 2499, z: 2989 }, island: { x: 2576, z: 3029 } }, CITY = { east: { x: 2559, z: 3300 }, west: { x: 2556, z: 3300 } }, SHANTAY = { north: { x: 3304, z: 3121 }, south: { x: 3304, z: 3114 } }, VOLCANO = { top: { x: 2856, z: 3167 }, under: { x: 2856, z: 9567 } }, TREE_DOOR: Pt = { x: 2465, z: 3490 }, MONKS: Pt = { x: 3046, z: 3236 };
export const SWAMP_GATE: Pt = { x: 3444, z: 3459 }, IN_SWAMP: Pt = { x: 3444, z: 3457 }, GROTTO_BRIDGE: Pt = { x: 3440, z: 3328 }, onGrotto = (p: Pt) => p.x > 3430 && p.x < 3450 && p.z >= 3330 && p.z < 3345;
/** Varrock sewers: the web lies between the manhole and the giants. */
export const MANHOLE: Pt = { x: 3237, z: 3459 }, SEWER: Pt = { x: 3237, z: 9859 }, SEWER_WEB: Pt = { x: 3210, z: 9898 };
/** Cairn Isle: south through the jungle from Brimhaven, over the rocks (Agility 15) and a bridge that throws some people off. */
export const JUNGLE_STRIP: Pt = { x: 2766, z: 3147 }, ROCKS_EAST: Pt = { x: 2795, z: 2979 }, ROCKS_WEST: Pt = { x: 2791, z: 2979 };
export const onKaramja = (p: Pt) => p.x > 2740 && p.x < 2970 && p.z > 2870 && p.z < 3240;
/** The Kharazi's undergrowth is thinnest here: `open` ground on both sides, and what grows between can be cut. */
export const UNDERGROWTH = { north: { x: 2816, z: 2941 }, south: 2934, plants: [2889, 2890, 2892, 2893] };
/** The next tile to step on, or plant to cut, on the shortest way south. A cut goes straight on only and lands two tiles further, which must be open or hold another plant. */
export function cutThrough(from: Pt, plants: Set<string>, open: (x: number, z: number) => boolean, south: number): Pt | null {
    const queue: { x: number; z: number; first?: Pt }[] = [from], seen = new Set([`${from.x},${from.z}`]);
    for (const at of queue) {
        if (at.z <= south) return at.first ?? null;
        for (const [dx, dz] of [[0, -1], [1, 0], [-1, 0], [0, 1]] as const) {
            const next = { x: at.x + dx, z: at.z + dz }, plant = plants.has(`${next.x},${next.z}`), to = plant ? { x: next.x + dx, z: next.z + dz } : next, key = `${to.x},${to.z}`;
            if (seen.has(key) || !(plants.has(key) || open(to.x, to.z))) continue;
            seen.add(key); queue.push({ ...to, first: at.first ?? next });
        }
    }
    return null;
}
/** Without a `tele` it's on foot from Camelot. */
/** `tree`: one floor up in the Grand Tree. */
export type Talk = { npc: number; who: string; at: Pt & { level?: number }; tree?: true; box?: number; stronghold?: boolean; west?: true; tele?: keyof typeof TELES };
export const TALKS: Record<number, Talk> = {
    3577: { npc: 162, who: 'a gnome trainer', at: { x: 2469, z: 3423 }, box: 3578, stronghold: true },
    3570: { npc: 170, who: 'the gnome pilot', at: { x: 2848, z: 3498 }, box: 3571 },   // the glider on White Wolf Mountain; the other pilots don't want it
    2792: { npc: 0, who: 'Hans', at: { x: 3207, z: 3233 }, tele: 'lumbridge' },
    2793: { npc: 801, who: 'Abbot Langley', at: { x: 3058, z: 3484 }, tele: 'falador' },
    2794: { npc: 747, who: 'Oziach', at: { x: 3069, z: 3517 }, box: 2795, tele: 'varrock' },
    2796: { npc: 883, who: 'Sir Prysin', at: { x: 3204, z: 3473 }, tele: 'varrock' },
    2797: { npc: 783, who: 'Wilough', at: { x: 3221, z: 3435 }, box: 2798, tele: 'varrock' },
    2799: { npc: 296, who: 'General Bentnoze', at: { x: 2958, z: 3511 }, box: 2800, tele: 'falador' },
    3575: { npc: 603, who: 'Heckel Funch', at: { x: 2492, z: 3488, level: 1 }, box: 3576, stronghold: true, tree: true },
    2778: { npc: 558, who: 'Gerrant', at: { x: 3013, z: 3225 }, tele: 'falador' },
    3566: { npc: 618, who: 'an examiner', at: { x: 3362, z: 3341 }, box: 3567, tele: 'varrock' },
    3568: { npc: 1008, who: 'Hamid', at: { x: 3375, z: 3285 }, box: 3569, tele: 'varrock' },
    3564: { npc: 1182, who: 'Lord Iorwerth', at: { x: 2204, z: 3252 }, box: 3565, west: true },
};
/** `at`: beside the crate, or where the `climb` to it starts. Without a `tele` it's on foot from Camelot. */
export type Search = { crate: Pt; at: Pt; tele?: keyof typeof TELES; climb?: Omit<Climb, 'at'>; holy?: true };
export const SEARCHES: Record<number, Search> = {
    2722: { crate: { x: 3309, z: 3503 }, at: { x: 3309, z: 3502 }, tele: 'varrock' },   // the lumber yard, over the broken fence
    3574: { crate: { x: 2576, z: 3464 }, at: { x: 2576, z: 3465 } },   // outside the dwarves' shed, south of the Fishing Guild
    3524: { crate: { x: 2459, z: 3179 }, at: { x: 2459, z: 3180 } },   // in the shed by the Observatory
    2773: { crate: { x: 3219, z: 9617 }, at: { x: 3209, z: 3215 }, tele: 'lumbridge', climb: { dir: 'down', name: /trapdoor/i } },   // under the castle kitchen
    2782: { crate: { x: 3213, z: 3216 }, at: { x: 3206, z: 3209 }, tele: 'lumbridge', climb: { dir: 'up' } },   // drawers in the castle
    2785: { crate: { x: 3166, z: 3309 }, at: { x: 3165, z: 3307 }, tele: 'lumbridge', climb: { dir: 'up', floors: 2 } },   // top of the mill
    3525: { crate: { x: 3026, z: 3628 }, at: { x: 3027, z: 3628 }, tele: 'falador' },   // from the room east of it, a wall is to the south; the Dark Warriors' Fortress, Wilderness level 14
    3579: { crate: { x: 2818, z: 3351 }, at: { x: 2818, z: 3352 }, tele: 'falador', holy: true },   // drawers on Entrana: nobody lands there with a weapon or armour
    3572: { crate: { x: 2702, z: 3409 }, at: { x: 2701, z: 3407 }, climb: { dir: 'up' } },   // the bookcase in the tower south of Seers' Village
    3573: { crate: { x: 2523, z: 3493 }, at: { x: 2521, z: 3492 }, climb: { dir: 'up' } },   // a house by the Baxtorian river
};
export const FENCE = { south: { x: 3305, z: 3492 }, north: { x: 3305, z: 3493 } }, VARROCK_BANK: Pt = { x: 3253, z: 3421 };
export const inYard = (p: Pt) => p.x >= 3295 && p.x <= 3315 && p.z >= FENCE.north.z && p.z <= 3515;
export const GNOME_GATE = { south: { x: 2461, z: 3381 }, north: { x: 2461, z: 3385 } }, inStronghold = (p: Pt) => p.x < 2505 && p.z >= 3385 && p.z < 3530;
const BOARD = 6980;   // trail_puzzle:com_2, see shared/puzzle_client.ts
export const LEVER_OUT: Pt = { x: 3154, z: 3924 }, WEB_SOUTH: Pt = { x: 3158, z: 3950 }, WEB: Pt = { x: 3158, z: 3951 };
export const LEVER_IN: Pt = { x: 2562, z: 3310 }, BANK: Pt = { x: 2655, z: 3283 }, SPADE_AT: Pt = { x: 2574, z: 3331 }, CAMELOT: Pt = { x: 2757, z: 3478 };
export const AT_PROFESSOR: Pt = { x: 2438, z: 3185 }, AT_MURPHY: Pt = { x: 2668, z: 3161 }, AT_KOJO: Pt = { x: 2569, z: 3248 };

const OURS = ['sam', 'samherb', 'samrange', 'samwood', 'test1', 'samfish'];
const GEAR = [/^rune longsword$/i, /^adamant full helm$/i, /^adamant platebody$/i, /^adamant kiteshield$/i, /^steel platelegs$/i, /^amulet of strength$/i];
const FOOD = /^shark$/i, POT = /^prayer potion\(\d\)$/i, ANTI = /^(super)?antipoison\(\d\)$/i, STR = /^super strength\(\d\)$/i;
const EAT_AT = 60, SIP_AT = 30, MIN_FOOD = 4;

// ---- Decisions, without a bot (clue.test.ts) ----
type Item = { id: number; name: string; count?: number };
const CONTENT = `${import.meta.dir}/../../server/content`, OBJ = readFileSync(`${CONTENT}/pack/obj.pack`, 'latin1');
const CASKETS = new Set([...OBJ.matchAll(/^(\d+)=trail_.*casket\r?$/gm)].map(m => +m[1]!));   // fishing nets bring up a "Casket" too
export const isClue = (i: Item) => /^clue scroll$/i.test(i.name), isCasket = (i: Item) => CASKETS.has(i.id);
/** Deserted Keep, between the lever and the web. Everything else up there is on the web's far side, also where it's further south. */
export const inKeep = (p: Pt) => p.x >= 3148 && p.x <= 3165 && p.z >= 3917 && p.z <= 3950;

/** `have`: everything carried and banked. */
export function nextStep(have: Item[]): 'open' | 'tools' | 'dig' | 'talk' | 'search' | 'unknown clue' | 'no clue' {
    if (have.some(isCasket)) return 'open';
    const clue = have.find(isClue);
    if (!clue) return 'no clue';
    if (TALKS[clue.id]) return 'talk';
    if (SEARCHES[clue.id]) return 'search';
    const dig = DIGS[clue.id];
    if (!dig) return 'unknown clue';
    return dig.tools.every(t => have.some(i => i.id === t)) ? 'dig' : 'tools';
}

/** Why he must not set out, or null. */
export function notReady(worn: Item[], pack: Item[], drill: boolean): string | null {
    const all = [...worn, ...pack], dear = all.find(i => /dragon|abyssal/i.test(i.name));
    if (dear) return `${dear.name} must stay in the bank`;
    if (!worn.some(i => GEAR[0]!.test(i.name))) return 'no sword in hand for the web';
    const food = pack.filter(i => FOOD.test(i.name)).length;
    if (food < 10) return `only ${food} sharks`;
    if (!pack.some(i => POT.test(i.name))) return 'no prayer potion';
    if (drill) { const i = all.find(i => isClue(i) || isCasket(i) || TOOLS.includes(i.id)); return i ? `${i.name} must stay in the bank for a drill` : null; }
    if (all.some(isCasket)) return 'open the casket first';
    const dig = DIGS[pack.find(i => DIGS[i.id])?.id ?? 0];
    if (!dig) return 'no clue packed';
    const n = (re: RegExp) => pack.filter(i => re.test(i.name)).reduce((n, i) => n + (i.count ?? 1), 0);
    if (!dig.route && (n(/^law rune$/i) < 1 || n(/^air rune$/i) < 5)) return 'no runes to teleport home';
    if (dig.tele && !pack.some(i => TELES[dig.tele!].rune.test(i.name))) return `no rune for the ${dig.tele} teleport`;
    if (dig.tele) return missingTools(dig, pack);
    if (!dig.route && n(/^coins$/i) < 30) return 'no coins for the ogre at the bridge or the ship';
    if (!dig.route && !pack.some(i => ANTI.test(i.name))) return 'no antipoison';
    return missingTools(dig, pack);
}
function missingTools(dig: Dig, pack: Item[]) {
    const missing = dig.tools.filter(t => !pack.some(i => i.id === t));
    return missing.length ? `tools missing: ${missing.join(', ')}` : null;
}

/** The way back to the web from wherever he is: from the nearest point of the route, never straight across the hellhounds. */
export function wayBack(at: Pt, route: Pt[]): Pt[] {
    const off = (p: Pt) => Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z));
    const i = route.reduce((best, p, i) => off(p) <= off(route[best]!) ? i : best, 0);
    return route.slice(0, i + 1).reverse();
}

/** The route he must have been on, going by where he is. */
export function routeFrom(at: Pt): Pt[] {
    const off = (r: Pt[]) => Math.min(...r.map(p => Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z))));
    return Object.values(DIGS).flatMap(d => d.route ? [d.route] : []).sort((a, b) => off(a) - off(b))[0]!;
}

// ---- The bot ----
const main = () => runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), q = questing(bot, sdk), STEP = process.env.STEP ?? 'status';
    const me = () => sdk.getState()!.player!, here = (): Pt => ({ x: me().worldX, z: me().worldZ });
    const tiles = (a: Pt, b: Pt) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)), near = (t: Pt & { level?: number }, d: number) => me().level === (t.level ?? 0) && tiles(here(), t) <= d;
    const life = me().lifeId, dead = () => me().isDead || me().lifeId !== life;
    const away = () => ogres() || onKaramja(here()) || lowWild(here()) || onTroll(here()) || onElves(here());
    const deep = () => here().z >= 3600 && here().z < 4000, ogres = () => ['city', 'ledge', 'island'].includes(where(here()));
    const pack = () => sdk.getInventory(), held = (id: number) => pack().find(i => i.id === id);
    const prayer = () => sdk.getSkill('Prayer')!.level;
    const log = (change: (p: { opened: number[]; rewards: Record<string, number>[] }) => void) => updateProgress(`${import.meta.dir}/clue_progress.json`, { opened: [], rewards: [] }, change);

    // ---- Staying alive ----
    let praying = false, shield: Dig['shield'] = 'protect_from_magic', tending: Promise<void> | null = null, leaving = false;
    const poisoned = () => sdk.getState()!.gameMessages.filter(m => m.type === 0 && /you have been poisoned/i.test(m.text)).reduce((t, m) => Math.max(t, m.tick), 0);
    let cured = poisoned();
    async function drink(re: RegExp) {
        const pot = pack().filter(i => re.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0], opt = pot?.optionsWithIndex.find(o => /drink/i.test(o.text));
        if (!pot || !opt) return false;
        await sdk.sendUseItem(pot.slot, opt.opIndex);
        return sdk.waitForCondition(() => pack().find(i => i.slot === pot.slot)?.id !== pot.id, 2_400).then(() => true, () => false);
    }
    /** Never two at once: a call made during another waits for it, then looks again. */
    async function tend() {
        while (tending) await tending.catch(() => {});
        tending = care();
        try { await tending; } finally { tending = null; }
    }
    async function care() {
        if (dead()) return;
        if (me().hp <= EAT_AT && h.has(FOOD)) { const hp = me().hp; await bot.eatFood(FOOD); console.log(`ate at ${hp}, ${h.count(FOOD)} left`); }
        if (praying && prayer() < SIP_AT) await drink(POT);
        if (praying && prayer() > 0) for (const p of [shield, 'protect_items'] as const) if (!sdk.isPrayerActive(p)) await bot.activatePrayer(p);
        const t = poisoned();
        if (t > cured && await drink(ANTI)) cured = t;
    }
    /** Throws when it's time to turn back. */
    function check() {
        if (dead()) throw new Error('died');
        if (leaving || !deep() && !away()) return;
        const other = sdk.getNearbyPlayers().find(p => !OURS.includes(p.name.toLowerCase()));
        if (other) throw new Error(`another player is here: ${other.name}`);
        if (h.count(FOOD) <= MIN_FOOD) throw new Error('food low');
    }

    // ---- Getting about ----
    /** walkTo, when stuck, opens whatever is nearest: by the goblin generals that is a pile of sacks, for ever. */
    async function openNear(t: Pt) {
        const door = (await sdk.scanNearbyLocs(8)).filter(l => /door|gate/i.test(l.name) && l.optionsWithIndex.some(o => /^open$/i.test(o.text))).sort((a, b) => tiles(a, t) - tiles(b, t))[0];
        if (door) await bot.openDoor(door);
    }
    async function go(t: Pt & { level?: number }, label: string, d = 2) {
        const timer = setInterval(() => { if (!tending) void tend().catch(() => {}); }, 800);
        try { for (let i = 0; i < 12 && !near(t, d); i++) { check(); if (!await h.walk(t, label, Math.max(0, d - 1))) await openNear(t); } }
        finally { clearInterval(timer); await tending?.catch(() => {}); }   // a shark half eaten would cut off a dig or a slash
        check();
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    async function lever(to: () => boolean) {
        for (let i = 0; i < 6 && !to() && !dead(); i++) {
            await tend();
            const l = (await sdk.scanNearbyLocs(6)).find(l => /^lever$/i.test(l.name) && l.optionsWithIndex.some(o => /pull/i.test(o.text)));
            if (l) await bot.interactLoc(l, /pull/i);
            await sdk.waitForCondition(s => to() || s.dialog.isOpen, 5_000).catch(() => {});
            if (!to()) await h.chat([/yes i'm brave/i]);
            await sdk.waitForCondition(to, 6_000).catch(() => {});
        }
        if (dead()) throw new Error('died');
        if (!to()) { await h.scan('no lever'); throw new Error(`stuck: the lever at ${h.pos()}`); }
        await sdk.waitForTicks(2);
        console.log(`lever: ${h.pos()}`);
    }
    /** Each cut works half the time, and the web is back after 100 ticks. The path map has it as a wall, so the step through is a plain click. */
    async function web(north: boolean) {
        await cut(WEB, north, () => tiles(here(), WEB) > 0 && inKeep(here()) !== north);
    }
    async function cut(web: Pt, north: boolean, through: () => boolean) {
        const to = { x: web.x, z: web.z + (north ? 1 : -1) };
        for (let i = 0; i < 40 && !through(); i++) {
            await tend(); check();
            const w = (await sdk.scanNearbyLocs(6)).find(l => l.x === web.x && l.z === web.z && l.optionsWithIndex.some(o => /slash/i.test(o.text)));
            if (w) { await bot.interactLoc(w, /slash/i); await sdk.waitForTicks(2); }
            else { await sdk.sendWalk(to.x, to.z); await sdk.waitForCondition(through, 3_000).catch(() => {}); }
        }
        if (!through()) { await h.scan('web'); throw new Error(`stuck: the web at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        console.log(`through the web: ${h.pos()}`);
    }
    async function climb(c: Climb) {
        await go(c.at, `the way ${c.dir}`, 1);
        for (let i = 0; i < (c.floors ?? 1); i++) if (!(await h.climb(c.dir, c.name))) { await h.scan('no stairs'); throw new Error(`no way ${c.dir} at ${h.pos()}`); }
    }
    async function toGiants(spot: Pt) {
        await go(MANHOLE, 'the manhole', 1);
        for (let i = 0; i < 6 && here().z < 6000; i++) {   // open it, then climb
            const m = (await sdk.scanNearbyLocs(4)).find(l => /^manhole$/i.test(l.name) && l.optionsWithIndex.some(o => /open|climb/i.test(o.text)));
            if (m) await bot.interactLoc(m, m.optionsWithIndex.some(o => /climb/i.test(o.text)) ? /climb/i : /open/i);
            await sdk.waitForCondition(() => here().z > 6000, 4_000).catch(() => {});
        }
        if (here().z < 6000) { await h.scan('manhole'); throw new Error(`stuck: the manhole at ${h.pos()}`); }
        await go({ x: SEWER_WEB.x, z: SEWER_WEB.z + 1 }, 'the web', 0);
        await cut(SEWER_WEB, false, () => here().z < SEWER_WEB.z);
        await go(spot, 'the giants', 0);
    }
    /** From Brimhaven through the jungle to the log over the river. A slip costs some health and lands him back on this side. */
    async function overLog() {
        await go(DOCKS.ardougne, 'the ship'); await sail(bot, sdk, DOCKS.ardougne);
        await go(JUNGLE_STRIP, 'the jungle', 1); await sdk.sendWalk(2768, 3145); await sdk.waitForTicks(4);
        const over = () => here().x >= LOG.east.x - 1;
        for (let i = 0; i < 8 && !over(); i++) { await go(LOG.west, 'the log', 1); await q.use(2332, 'the log', () => over() || here().z < 3046).catch(() => {}); await sdk.waitForTicks(3); }
        if (!over()) throw new Error(`stuck: the log at ${h.pos()}`);
    }
    const ways: Record<Way, (spot: Pt) => Promise<void>> = {
        swamp: async spot => {
            await morytania(bot, sdk).cross(true);
            await go(SWAMP_GATE, 'the swamp gate', 1); await q.use(3506, 'the swamp gate', () => here().z < 3458, [/yes|enter/i]);
            if (onGrotto(spot)) { await go(GROTTO_BRIDGE, 'the grotto bridge', 1); await q.use(3522, 'the grotto bridge', () => onGrotto(here())); }
        },
        'west ardougne': async () => { await go(CITY.east, 'the city gate', 1); await q.use(2048, 'the city gate', () => here().x <= CITY.west.x); },
        log: overLog,
        shipyard: async () => { await overLog(); await go(YARD_GATE, 'the shipyard gate', 1); await q.use(2438, 'the shipyard gate', () => here().x >= 2945, [/Glough sent me/i, /^Ka\.$/, /^Lu\.$/, /^Min\.$/]); },
        toban: async () => { await go(TOBAN.cave, "Toban's cave", 2); await q.use(2811, "Toban's cave", () => tiles(here(), TOBAN.island) < 15); },
        desert: async () => {
            await h.tollGate('east'); await go(SHANTAY.north, 'Shantay');
            for (const [id, n, name] of [[1823, 2, /^waterskin\(4\)$/i], [1854, 1, /^shantay pass$/i]] as const) if (!held(id)) await q.buy(id, n, SHANTAY.north, /^shantay$/i, name);
            const past = () => here().z <= 3116;
            for (let i = 0; i < 5 && !past(); i++) {
                const l = (await sdk.scanNearbyLocs(8)).filter(l => /^shantay pass$/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
                if (l) await bot.interactLoc(l, /^(go|walk|pass)-?\s?through$/i);
                await q.listen(past, [/^yes/i]);
            }
            if (!past()) throw new Error(`stuck: the pass at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
        },
        elves: spot => toElves(spot),
        volcano: async () => { await go(DOCKS.sarim, 'the ship'); await sail(bot, sdk, DOCKS.sarim); await go(VOLCANO.top, 'the volcano', 1); await q.use(492, 'the volcano', () => here().z > 9000); },
    };
    async function toElves(spot: Pt) {
        await go(ARANDAR, 'the Arandar gate', 1);
        await passing(bot, sdk, elves).travel({ x: spot.x, z: spot.z, l: 0 }, 'the spot', 1);
    }
    async function toIsle(spot: Pt) {
        await go(DOCKS.ardougne, 'the ship');
        await sail(bot, sdk, DOCKS.ardougne);
        await go(JUNGLE_STRIP, 'the jungle', 1);
        await sdk.sendWalk(2768, 3145); await sdk.waitForTicks(4);   // one long walk from here gets stuck between the trees
        await go(ROCKS_EAST, 'the rocks', 0);
        for (let i = 0; i < 10 && here().x > ROCKS_WEST.x + 1; i++) {   // a slip costs some health and he's back where he was
            await tend(); check();
            const l = (await sdk.scanNearbyLocs(6)).find(l => /^rocks$/i.test(l.name) && l.x === 2794 && l.z === ROCKS_EAST.z);
            if (l) await bot.interactLoc(l, /climb/i);
            await sdk.waitForCondition(() => here().x <= ROCKS_WEST.x + 1, 6_000).catch(() => {});
        }
        if (here().x > ROCKS_WEST.x + 1) throw new Error(`stuck: the rocks at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
        await go(spot, 'the isle', 1);
    }
    async function toJungle(spot: Pt) {
        await go(DOCKS.ardougne, 'the ship');
        await sail(bot, sdk, DOCKS.ardougne);
        await go(JUNGLE_STRIP, 'the jungle', 1);
        await sdk.sendWalk(2768, 3145); await sdk.waitForTicks(4);
        await go(UNDERGROWTH.north, 'the undergrowth', 1);
        for (let i = 0; i < 60 && here().z > UNDERGROWTH.south; i++) {
            await tend(); check();
            const at = here(), locs = (await sdk.scanNearbyLocs(15)).filter(l => UNDERGROWTH.plants.includes(l.id));
            const to = cutThrough(at, new Set(locs.map(l => `${l.x},${l.z}`)), (x, z) => isTileWalkable(0, x, z), UNDERGROWTH.south);
            if (!to) throw new Error(`no way through the undergrowth from ${h.pos()}`);
            const l = locs.find(l => l.x === to.x && l.z === to.z);
            if (l) await sdk.sendInteractLoc(l.x, l.z, l.id, 1); else await sdk.sendWalk(to.x, to.z);
            await sdk.waitForCondition(() => here().x !== at.x || here().z !== at.z, 9_000).catch(() => {});
        }
        if (here().z > UNDERGROWTH.south) throw new Error(`stuck: the undergrowth at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
        await go(spot, 'the spot', 1);
    }
    const city = ogreCity(bot, sdk, go);
    async function out(route?: Pt[]) {
        leaving = true;
        if (!route) { await tend(); if (lowWild(here()) && here().z >= 3680) await go(teleSpot(here()), 'where teleports work', 4); await city.teleport(); praying = false; await bot.deactivateAllPrayers(); return; }
        if (!inKeep(here())) { for (const p of wayBack(here(), route)) await go(p, 'the way back'); await web(false); }
        await go(LEVER_OUT, 'the lever');
        await lever(() => !deep());
        praying = false;
        await bot.deactivateAllPrayers();
    }

    // ---- The bank ----
    async function openBank() {
        if (inYard(here())) { await fence(false); await go(VARROCK_BANK, 'Varrock bank', 4); }   // no other way out
        if (inRing(here())) await forfeit(sdk, h);
        if (tiles(here(), LOBBY) < 60) await go(VARROCK_BANK, 'Varrock bank', 4);   // while he still holds the gate's 10 coins
        let r = await bot.openBank();
        if (r.reason === 'no_bank_found' && tiles(here(), BANK) < 350) { if (inStronghold(here())) await gnomeGate(false); await go(BANK, 'Ardougne bank', 4); r = await bot.openBank(); }   // a step that broke off left him in the country
        if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
    }
    async function depositAll() {
        for (const id of new Set(pack().map(i => i.id))) await bot.depositItem(pack().find(i => i.id === id)!, -1);
        if (pack().length) throw new Error(`could not bank ${pack().map(i => i.name).join(', ')}`);
    }
    async function take(re: RegExp, n: number) {   // fullest potions first
        for (const it of sdk.getBankItems().filter(i => re.test(i.name)).sort((a, b) => b.name.localeCompare(a.name))) {
            const need = n - h.count(re);
            if (need > 0) await bot.withdrawItem(it, Math.min(need, it.count));
        }
        if (h.count(re) < n) throw new Error(`only ${h.count(re)} of ${n} ${re}`);
    }
    async function takeId(id: number) {
        const it = sdk.getBankItems().find(i => i.id === id);
        if (!it || !(await bot.withdrawItem(it, 1)).success) throw new Error(`item ${id} is not in the bank`);
    }
    /** From an open bank. Ardougne and the Observatory are a walk from there. */
    async function toCamelot() {
        const far = () => tiles(here(), CAMELOT) > 350;
        if (far()) { await take(/^law rune$/i, 1); await take(/^air rune$/i, 5); }
        await bot.closeBank();
        for (let i = 0; i < 5 && far(); i++) { await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT); await sdk.waitForCondition(() => near(CAMELOT, 15), 6_000).catch(() => {}); }
        if (far()) throw new Error(`the Camelot teleport failed: ${h.messages().slice(-2).join(' ')}`);   // no crossing the map on foot with the clue
    }
    const everything = (): Item[] => [...pack(), ...sdk.getBankItems()];

    // ---- Steps ----
    async function talkTo(id: number, at: Talk['at'], label: string) {
        await go(at, label, 3);
        await sdk.waitForCondition(() => sdk.getNearbyNpcs().some(n => n.id === id), 20_000).catch(() => {});
        for (let i = 0; i < 5 && !sdk.getState()!.dialog.isOpen; i++) {
            const n = sdk.getNearbyNpcs().find(n => n.id === id);
            if (!n) { await h.scan(`no ${label}`); throw new Error(`${label} is not there`); }
            if (i) await h.walk({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z }, label, 0);   // they wander behind walls: onto his tile goes round by the door
            await bot.talkTo(n);
            await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).catch(() => {});
        }
        console.log(`${label}:${(await h.chat([/treasure trails/i, /lost my navigation chart/i])).slice(0, 300)}`);
    }
    /** The Stronghold's gate walks him through by itself; the path map has it as a wall. */
    async function gnomeGate(north: boolean) {
        await go(north ? GNOME_GATE.south : GNOME_GATE.north, 'the gnome gate', 1);
        for (let i = 0; i < 5 && inStronghold(here()) !== north; i++) {
            const g = (await sdk.scanNearbyLocs(8)).find(l => /^gate$/i.test(l.name) && l.optionsWithIndex.some(o => /open/i.test(o.text)));
            if (g) await sdk.sendInteractLoc(g.x, g.z, g.id, g.optionsWithIndex.find(o => /open/i.test(o.text))!.opIndex);
            await sdk.waitForCondition(() => inStronghold(here()) === north, 8_000).catch(() => {});
        }
        if (inStronghold(here()) !== north) { await h.scan('gate'); throw new Error(`stuck: the gnome gate at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        await sdk.waitForTicks(2);
        console.log(`through the gnome gate: ${h.pos()}`);
    }
    const solveBox = async (box: number) => { await play(sdk, BOARD, async () => { await tend(); await sdk.sendUseItem(held(box)!.slot, 1); }); await bot.closeInterface(); };
    async function talk() {
        await openBank();
        const clue = everything().find(i => TALKS[i.id]);
        if (!clue) throw new Error('no clue that wants a talk');
        const t = TALKS[clue.id]!;
        if (t.box && puzzleBoard(sdk) === undefined) throw new Error('this one hands out a puzzle box: start shared/puzzle_client.ts as the game client first');
        await depositAll();
        if (t.west) await cheapGear();
        await takeId(clue.id);
        if (t.box && sdk.getBankItems().some(i => i.id === t.box)) await takeId(t.box);
        if (t.tele || t.tree || t.west) { await take(/^law rune$/i, 2); await take(/^air rune$/i, 10); }
        if (t.tele) await take(TELES[t.tele].rune, 1);
        await take(FOOD, t.west ? 15 : 5);
        if (t.tele) { await bot.closeBank(); await teleport(t.tele); } else await toCamelot();
        if (t.west) await toElves(t.at);
        if (t.stronghold && !inStronghold(here())) await gnomeGate(true);
        if (t.tree && me().level === 0) { await go(TREE_DOOR, 'the Grand Tree', 1); await q.use(1967, 'the tree door', () => here().z >= 3493); await q.use(1747, 'the ladder', () => me().level === 1); }
        let before = counts();
        if (!t.box || !held(t.box)) await talkTo(t.npc, t.at, t.who);
        if (t.box && held(clue.id)) {
            if (!held(t.box)) throw new Error(`no puzzle box from ${t.who}: ${h.messages().slice(-2).join(' ')}`);
            await solveBox(t.box);
            before = counts();
            await talkTo(t.npc, t.at, t.who);
        }
        if (held(clue.id)) throw new Error(`${t.who} did not take the clue`);
        await settle(clue.id, before);
        if (inStronghold(here()) && !t.tree) await gnomeGate(false);
        if (t.tele || t.west || t.tree) await teleport('camelot');
        await go(BANK, 'Ardougne bank', 4);
        await openBank(); await depositAll(); await bot.closeBank();
        console.log('done: talked');
    }
    async function teleport(to: keyof typeof TELES) {
        const t = TELES[to];
        for (let i = 0; i < 6 && !near(t, 15); i++) { await sdk.sendClickComponent(t.spell); await sdk.waitForCondition(() => near(t, 15), 5_000).catch(() => {}); }
        if (!near(t, 15)) throw new Error(`the teleport failed: ${h.messages().slice(-2).join(' ')}`);
    }
    async function fence(north: boolean) {
        const over = () => here().z >= FENCE.north.z === north;
        await go(north ? FENCE.south : FENCE.north, 'the fence', north ? 0 : 1);   // inside, the fence's own tile can't be stood on
        for (let i = 0; i < 5 && !over(); i++) {
            const f = (await sdk.scanNearbyLocs(4)).find(l => l.x === FENCE.north.x && l.z === FENCE.north.z && l.optionsWithIndex.some(o => /climb/i.test(o.text)));
            if (f) await bot.interactLoc(f, /climb/i);
            await sdk.waitForCondition(over, 5_000).catch(() => {});
        }
        if (!over()) throw new Error(`stuck: the fence at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
        await sdk.waitForTicks(2);
    }
    async function toEntrana() {
        await go(MONKS, "Entrana's monks", 3); await h.talk(/^monk of entrana$/i, [/ready to go/i]);
        await sdk.waitForCondition(() => here().x < 2900, 30_000).catch(() => {}); await sdk.waitForTicks(3);
        if (here().x >= 2900) throw new Error(`not on Entrana: ${h.messages().slice(-2).join(' ')}`);
        for (let i = 0; i < 3 && me().level > 0; i++) {
            const plank = (await sdk.scanNearbyLocs(8)).find(l => /gangplank/i.test(l.name) && l.optionsWithIndex.length);
            if (plank) await bot.interactLoc(plank, 1);
            await sdk.waitForCondition(() => me().level === 0, 8_000).catch(() => {});
        }
    }
    async function search() {
        await openBank();
        const clue = everything().find(i => SEARCHES[i.id]);
        if (!clue) throw new Error('no clue that wants a crate searched');
        const s = SEARCHES[clue.id]!;
        const leave = !!s.climb || !!s.tele && !inYard(s.at);   // the yard's way out is the fence
        await depositAll();
        if (s.at.z >= 3528) await cheapGear();
        if (s.holy) await q.strip();
        await takeId(clue.id);
        await take(/^law rune$/i, 2); await take(/^air rune$/i, 10);
        if (s.tele) await take(TELES[s.tele].rune, 1);
        await take(FOOD, 10);
        if (s.tele) { await bot.closeBank(); await teleport(s.tele); } else await toCamelot();
        if (inYard(s.at)) await fence(true);
        if (s.holy) await toEntrana();
        if (s.climb) await climb({ at: s.at, ...s.climb }); else await go(s.at, 'the crate', 0);
        const before = counts();
        for (let i = 0; i < 6 && held(clue.id); i++) {   // drawers have to be opened first
            const c = (await sdk.scanNearbyLocs(15)).find(l => l.x === s.crate.x && l.z === s.crate.z && l.optionsWithIndex.some(o => /search|open/i.test(o.text)));
            if (c) await bot.interactLoc(c, c.optionsWithIndex.some(o => /search/i.test(o.text)) ? /search/i : /open/i);
            await sdk.waitForCondition(() => !held(clue.id), 6_000).catch(() => {});
        }
        if (held(clue.id)) { await h.scan('crate'); throw new Error(`nothing in the crate: ${h.messages().slice(-2).join(' ')}`); }
        await settle(clue.id, before);
        if (leave) await teleport('camelot');
        await openBank(); await depositAll();
        if (s.holy) await cheapGear();
        await bot.closeBank();
        console.log('done: searched');
    }
    async function duelDig(clue: number) {
        await depositAll();
        for (const id of [clue, ...DIGS[clue]!.tools]) await takeId(id);
        await take(/^coins$/i, 100);
        await bot.closeBank();
        await go(LOBBY, 'the arena lobby');
        await startDuel(sdk, process.env.MATE ?? 'samherb', true);
        try { await digUp(clue); } finally { await forfeit(sdk, h); }
        await openBank(); await depositAll(); await bot.closeBank();
        console.log('done: casket, out of the duel');
    }
    async function tools() {
        await openBank();
        const clue = everything().find(i => isClue(i) && DIGS[i.id]);
        if (!clue) throw new Error('no coordinate clue that this script knows');
        await depositAll();
        await takeId(clue.id);   // all three only answer while it is carried
        for (const t of TOOLS) if (sdk.getBankItems().some(i => i.id === t)) await takeId(t);
        await take(FOOD, 5);
        await toCamelot();
        const get = async (id: number, what: string, how: () => Promise<void>) => {
            if (held(id)) return;
            await how();
            if (!held(id)) throw new Error(`no ${what}: ${h.messages().slice(-2).join(' ')}`);
            console.log(`got the ${what}`);
        };
        await get(SPADE, 'spade', async () => {
            await go(SPADE_AT, 'the spade', 0);   // it lies inside a house: any nearer spot can be across the wall
            await sdk.waitForCondition(() => sdk.getGroundItems().some(g => g.id === SPADE), 90_000).catch(() => {});
            const g = sdk.getGroundItems().find(g => g.id === SPADE);
            if (g) await bot.pickupItem(g);
        });
        // The order matters: each only helps once the one before has.
        await get(SEXTANT, 'sextant', async () => { await talkTo(PROFESSOR, AT_PROFESSOR, 'the professor'); await talkTo(MURPHY, AT_MURPHY, 'Murphy'); });
        await get(WATCH, 'watch', () => talkTo(KOJO, AT_KOJO, 'Brother Kojo'));
        await get(CHART, 'chart', () => talkTo(PROFESSOR, AT_PROFESSOR, 'the professor'));
        await go(BANK, 'Ardougne bank', 4);
        await openBank(); await depositAll(); await bot.closeBank();
        console.log('done: spade, sextant, watch and chart are banked with the clue');
    }

    /** Nothing dear goes into the Wilderness. Starts and ends at an emptied pack. */
    async function cheapGear() {
        await bot.closeBank();
        for (const e of [...sdk.getEquipment()]) if (!GEAR.some(re => re.test(e.name))) await bot.unequipItem(e);
        await openBank(); await depositAll();
        const wear = GEAR.filter(re => !sdk.getEquipment().some(e => re.test(e.name)));
        for (const re of wear) await take(re, 1);
        await bot.closeBank();
        for (const re of wear) await bot.equipItem(re);
        await openBank(); await depositAll();
    }
    async function prepare(clue: number | null) {
        const lever = clue === null || !!DIGS[clue]!.route;
        await openBank(); await depositAll();
        if (lever) { await toCamelot(); await go(BANK, 'Ardougne bank', 4); }
        await cheapGear();
        if (me().hp < me().maxHp - 19) { const n = Math.floor((me().maxHp - me().hp) / 20); await take(FOOD, n); await bot.closeBank(); for (let i = 0; i < n; i++) await bot.eatFood(FOOD); await openBank(); }
        if (clue !== null) for (const id of [clue, ...DIGS[clue]!.tools]) await takeId(id);
        const tele = clue !== null && DIGS[clue]!.tele;
        if (!lever) { await take(/^law rune$/i, 3); await take(/^air rune$/i, 10); if (tele) await take(TELES[tele].rune, 2); if (!tele || DIGS[clue!]!.way) await take(/^coins$/i, 200); }
        await take(POT, lever ? 2 : 3); await take(ANTI, lever ? 1 : 2); if (sdk.getBankItems().some(i => STR.test(i.name))) await take(STR, 1); await take(FOOD, Math.min(12, 28 - pack().length));
        await bot.closeBank();
        const why = notReady(sdk.getEquipment(), pack(), clue === null);
        if (why) throw new Error(why);
        console.log(`packed: ${pack().map(i => i.name).join(', ')} | worn ${sdk.getEquipment().map(e => e.name).join(', ')}`);
    }

    async function kill(w: NearbyNpc, id: number) {
        const t0 = Date.now(), find = () => sdk.getNearbyNpcs().find(n => n.id === id && n.index === w.index);
        let sent = 0, low = w.hp ?? 999;
        console.log(`${w.name} (level ${w.combatLevel}) at ${w.x},${w.z}`);
        if (sdk.getSkill('Strength')!.level <= sdk.getSkill('Strength')!.baseLevel) await drink(STR);
        for (let n = find(); n && n.hp !== 0; n = find()) {
            check(); await tend();
            if (Date.now() - t0 > 150_000) throw new Error('the wizard is taking too long');
            low = Math.min(low, n.hp ?? low);
            const tick = sdk.getState()!.tick;
            if (me().combat.targetIndex !== n.index && tick - sent > 2 || tick - sent > 20) { sent = tick; await sdk.sendInteractNpc(n.index, n.optionsWithIndex.find(o => /attack/i.test(o.text))?.opIndex ?? 2); }
            await sdk.waitForTicks(1);
        }
        await sdk.waitForCondition(() => !find(), 6_000).catch(() => {});
        await sdk.waitForTicks(3);   // the kill is noted a moment after he falls
        console.log(`wizard gone after ${Math.round((Date.now() - t0) / 1000)}s, last seen at ${low} hp | hp ${me().hp}, food ${h.count(FOOD)}, prayer ${prayer()}`);
    }
    async function digUp(clue: number) {
        const d = DIGS[clue]!, wizard = () => sdk.getNearbyNpcs().find(n => n.id === d.guardian && n.hp !== 0 && n.distance <= 10), shielded = () => sdk.isPrayerActive(d.shield);
        for (let i = 0; i < 5; i++) {
            check();
            praying = !d.tele && !d.duel || !!d.guardian; await tend();
            const w = wizard();
            if (w) { await kill(w, d.guardian!); continue; }
            await go(d.stand ?? d, 'the spot', d.stand ? 0 : 1);
            await h.chat();
            while (praying && prayer() < 60 && await drink(POT)) await sdk.waitForTicks(2);
            for (let n = 0; n < 4 && praying && !shielded(); n++) { await tend(); await sdk.waitForTicks(1); }
            if (praying && !shielded()) throw new Error(`${d.shield} is not on`);   // he strikes the moment he appears
            const spade = held(SPADE)!, op = spade.optionsWithIndex.find(o => /dig/i.test(o.text))?.opIndex ?? 1;
            await sdk.sendUseItem(spade.slot, op);
            await sdk.waitForCondition(() => !!held(d.casket) || !!wizard(), 5_000).catch(() => {});
            if (held(d.casket)) { console.log('CASKET'); await h.chat(); return; }
            if (!wizard()) console.log(`dug at ${h.pos()}, nothing: ${h.messages().slice(-2).join(' ')}`);
        }
        throw new Error('no casket after five tries');
    }
    /** Out of the Wilderness, or off the ogres' island, and into the bank. `why` he's leaving goes into the error if he doesn't make it. */
    async function home(route: Pt[] | undefined, why: string) {
        const stillOut = () => deep() || away() || !route && tiles(here(), CAMELOT) > 250;
        // Whatever goes wrong on the way out, keep trying: standing still out there is worse.
        for (let i = 0; i < 5 && stillOut() && !dead(); i++) await out(route).catch(e => console.log(`way out: ${(e as Error).message}`));
        if (dead()) throw new Error(`DIED (${why})`);
        if (stillOut()) throw new Error(`STILL OUT THERE at ${h.pos()}: run any step again to bring him home`);
        if (route) await go(BANK, 'Ardougne bank', 4); else await go(OGRES.seers, "Seers' bank", 3);
        await openBank(); await depositAll(); await bot.closeBank();
    }
    async function trip(clue: number | null, route?: Pt[]) {
        await prepare(clue);
        const rec = recordTrip(sdk, `${import.meta.dir}/clue_trips_progress.json`, FOOD);
        rec.title(clue === null ? `drill to ${route!.at(-1)!.x},${route!.at(-1)!.z}` : `clue ${clue}`);
        let why = 'there and back';
        try {
            if (clue !== null) shield = DIGS[clue]!.shield;
            if (route) { await go(LEVER_IN, 'the Ardougne lever', 1); await lever(deep); }
            try {
                check();
                if (route) {
                    await go(WEB_SOUTH, 'the web', 1); await web(true);
                    for (const p of route) await go(p, 'the route');
                } else if (clue !== null && DIGS[clue]!.tele) {
                    await teleport(DIGS[clue]!.tele!);
                    if (DIGS[clue]!.climb) await climb(DIGS[clue]!.climb!);
                    if (DIGS[clue]!.way) await ways[DIGS[clue]!.way!](DIGS[clue]!);
                    if (DIGS[clue]!.sewer) await toGiants(DIGS[clue]!.stand!); else await go(DIGS[clue]!.stand ?? DIGS[clue]!, 'the spot', 1);
                } else if (clue !== null && DIGS[clue]!.isle) await toIsle(DIGS[clue]!);
                else if (clue !== null && DIGS[clue]!.jungle) await toJungle(DIGS[clue]!);
                else { await go(OGRES.gateOut, 'the city gate', 2); praying = true; await city.toIsland(); }
                console.log(`there: ${h.pos()} hp ${me().hp} food ${h.count(FOOD)}`);
                if (clue !== null) { await digUp(clue); why = 'casket'; }
            } catch (e) { why = (e as Error).message; console.log(`turning back: ${why} | hp ${me().hp} food ${h.count(FOOD)} at ${h.pos()}`); }
            await home(route, why);
            console.log(`${why === 'casket' || why === 'there and back' ? 'done' : 'failed'}: ${why}, hp ${me().hp}`);
        } catch (e) { why = (e as Error).message; throw e; }
        finally { rec.stop(why); }
    }

    const counts = () => pack().reduce<Record<string, number>>((n, i) => { n[i.name] = (n[i.name] ?? 0) + i.count; return n; }, {});
    /** A step is handed in: notes the next clue, or takes the reward. `before`: the pack ahead of it. */
    async function settle(step: number, before: Record<string, number>) {
        await sdk.waitForCondition(s => !!s.interface?.isOpen || pack().some(isClue), 6_000).catch(() => {});
        await sdk.waitForTicks(2);
        if (!pack().some(isClue)) {
            // The reward comes only once its window is shut, and a logout before that could lose it.
            await bot.closeInterface();
            const gained = () => Object.entries(counts()).map(([n, c]) => [n, c - (before[n] ?? 0)] as const).filter(([, c]) => c > 0);
            await sdk.waitForCondition(() => gained().length > 0, 10_000).catch(() => {});
            await sdk.waitForTicks(3);
            const got = Object.fromEntries(gained());
            console.log(`REWARD: ${Object.entries(got).map(([n, c]) => `${n} x${c}`).join(', ') || 'nothing in the pack?'}`);
            for (const m of h.messages().slice(-4)) console.log(`> ${m}`);
            log(p => { p.opened.push(step); p.rewards.push(got); });
        } else { await h.chat(); log(p => { p.opened.push(step); }); }
        report(pack());
    }
    async function open() {
        await openBank();
        const casket = everything().find(isCasket);
        if (!casket) throw new Error('no casket');
        await depositAll(); await takeId(casket.id); await bot.closeBank();
        const c = held(casket.id)!;
        await sdk.sendUseItem(c.slot, c.optionsWithIndex.find(o => /open/i.test(o.text))?.opIndex ?? 1);
        await sdk.waitForCondition(() => !held(casket.id), 6_000);
        await settle(casket.id, {});
        if (pack().length) { await openBank(); await depositAll(); await bot.closeBank(); }
        console.log('done: opened');
    }
    function report(have: Item[]) {
        for (const i of have.filter(i => isClue(i) || isCasket(i))) console.log(`${i.name} ${i.id}: ${describe(i.id)}`);
        console.log(`next: ${nextStep(have)} | tools held: ${TOOLS.filter(t => have.some(i => i.id === t)).length} of ${TOOLS.length}`);
    }

    await bot.closeInterface();
    if (away()) { shield = 'protect_from_melee'; praying = true; await home(undefined, 'left there by an earlier run'); console.log(`failed: ${STEP} not run, but he is home`); }
    else if (deep()) { praying = true; await home(routeFrom(here()), 'left there by an earlier run'); console.log(`failed: ${STEP} not run, but he is home from the Wilderness`); }
    else if (STEP === 'status') { await openBank(); report(everything()); await bot.closeBank(); }
    else if (STEP === 'tools') await tools();
    else if (STEP === 'drill') { const d = DIGS[+(process.env.CLUE ?? 3558)]!; shield = d.shield; await trip(null, process.env.TO === 'far' ? d.route! : d.route!.slice(0, 2)); }
    else if (STEP === 'dig') {
        await openBank();
        const have = everything(), next = nextStep(have);
        report(have);
        if (next !== 'dig') throw new Error(`not digging: ${next}`);
        const clue = have.find(isClue)!.id;
        if (DIGS[clue]!.duel) await duelDig(clue); else await trip(clue, DIGS[clue]!.route);
    }
    else if (STEP === 'talk') await talk();
    else if (STEP === 'search') await search();
    else if (STEP === 'open') await open();
    else throw new Error(`no step ${STEP}`);
}, { timeout: 40 * 60_000 });

/** Name and text of a clue, from the server's own files. */
export function describe(id: number): string {
    const name = OBJ.match(new RegExp(`^${id}=(.+?)\\r?$`, 'm'))?.[1];
    const block = readFileSync(`${CONTENT}/scripts/minigames/game_trail/configs/trail_hard.obj`, 'latin1').split(/^\[/m).find(b => b.startsWith(`${name}]`)) ?? '';
    return `${name} | ${block.match(/^param=trail_desc,(.+?)\r?$/m)?.[1] ?? 'no text'} | ${block.match(/^param=trail_coord,(.+?)\r?$/m)?.[1] ?? 'no coordinates'}`;
}

if (import.meta.main) await main();
