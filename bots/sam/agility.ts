import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Agility laps. Gnome Stronghold course until Agility 52, then the Wilderness course (level 52, ~50 Wilderness).
// Each obstacle: nearest loc with that name + option, wait for the Agility XP drop. Eats sharks under 50 HP.
//   COURSE=gnome|wild TARGET=99 MINUTES=60 bun --env-file=bots/sam/bot.env bots/sam/agility.ts
const COURSE = process.env.COURSE ?? 'gnome';
const TARGET = Number(process.env.TARGET ?? (COURSE === 'gnome' ? 52 : 99));
const MINUTES = Number(process.env.MINUTES ?? 60);
const FOOD = /^shark$/i;
const EDGE_BANK = { x: 3094, z: 3493 };
// A step is [loc name, option, raw fallback]. Gnome obstacles on bridge tiles (log, branch, rope) never show up in
// scanNearbyLocs, so those are clicked by map coord + loc id (from content/maps/m38_53.jm2).
type Step = [RegExp, RegExp, { x: number; z: number; id: number }?];
// route: waypoints walked in order when the start isn't reachable directly. The long-path walker strands sam outside the
// gnome course fence, so go in through the Stronghold gate (opened if closed) in short hops.
const COURSES: Record<string, { start: { x: number; z: number }; route?: { x: number; z: number }[]; steps: Step[] }> = {
    gnome: {
        start: { x: 2474, z: 3437 },
        route: [{ x: 2461, z: 3382 }, { x: 2461, z: 3390 }, { x: 2465, z: 3400 }, { x: 2474, z: 3420 }],
        steps: [[/^log balance$/i, /walk-across/i, { x: 2474, z: 3435, id: 2295 }],
            [/^obstacle net$/i, /climb-over/i, { x: 2473, z: 3425, id: 2285 }],
            [/^tree branch$/i, /^climb$/i, { x: 2473, z: 3422, id: 2313 }],
            [/^balancing rope$/i, /walk-on/i, { x: 2478, z: 3420, id: 2312 }],
            [/^tree branch$/i, /climb-down/i, { x: 2486, z: 3419, id: 2314 }],
            [/^obstacle net$/i, /climb-over/i, { x: 2485, z: 3426, id: 2286 }],
            [/^obstacle pipe$/i, /squeeze/i, { x: 2484, z: 3431, id: 154 }]],
    },
    // Fenced too: in through the door at (2998, 3917), out through the gates at (2998, 3931). Coords from m46_61.jm2.
    wild: {
        start: { x: 3004, z: 3937 },
        steps: [[/^obstacle pipe$/i, /squeeze/i, { x: 3004, z: 3938, id: 2288 }],
            [/^ropeswing$/i, /swing/i, { x: 3005, z: 3952, id: 2283 }],
            [/^stepping stone$/i, /jump/i, { x: 3001, z: 3960, id: 2311 }],
            [/^log balance$/i, /walk-across/i, { x: 3001, z: 3945, id: 2297 }],
            [/^rocks$/i, /^climb$/i, { x: 2994, z: 3936, id: 2328 }]],
    },
};

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const agility = () => sdk.getSkill('Agility')!;
    const course = COURSES[COURSE];
    if (!course) throw new Error(`unknown COURSE=${COURSE}`);
    const start = { level: agility().baseLevel, xp: agility().experience };
    console.log(`start: agility ${start.level} on ${COURSE}, food ${h.count(FOOD)}`);
    const me = () => sdk.getState()!.player;
    const inWildCourse = () => me().worldX >= 2990 && me().worldX <= 3010 && me().worldZ >= 3918 && me().worldZ <= 3965;
    // Falls on the ropeswing / log drop sam into the pit under the course; its only ladder is at (3005, 10363).
    const outOfPit = async () => {
        if (me().worldZ < 6400) return;
        await h.walk({ x: 3005, z: 10362 }, 'pit ladder', 1);
        await h.climb('up', /ladder/i);
    };
    // Wilderness only: never carry the coins in, and keep 20 sharks.
    const bank = async () => {
        if (inWildCourse()) {
            await sdk.sendInteractLoc(2998, 3931, 2307, 1);
            await sdk.waitForCondition(() => me().worldZ < 3918, 20_000).catch(() => {});
        }
        // Leaving the Gnome Stronghold: retrace the gate route, opening the gate from inside.
        if (me().worldX < 2500 && me().worldZ > 3380 && me().worldZ < 3450) {
            for (const pt of [...COURSES.gnome.route!].reverse()) await h.walk(pt, 'leave stronghold', 2);
            const gate = sdk.findNearbyLoc(/^gate$/i);
            if (gate && gate.options.some(o => /open/i.test(o))) await bot.interactLoc(gate, /open/i);
            await h.walk({ x: 2461, z: 3376 }, 'out the gate', 2);
        }
        for (let i = 0; i < 15 && !(await h.walk(EDGE_BANK, 'edgeville bank')); i++);
        if (!(await bot.openBank()).success) throw new Error(`bank won't open at ${h.pos()}`);
        for (const it of sdk.getInventory().filter(i => !FOOD.test(i.name))) await bot.depositItem(it, -1);
        const f = sdk.getBankItems().find(i => FOOD.test(i.name));
        if (f && h.count(FOOD) < 20) await bot.withdrawItem(f, 20 - h.count(FOOD));
        await bot.closeBank();
        console.log(`banked: food ${h.count(FOOD)}`);
    };
    const toStart = async (tries: number) => {
        for (let i = 0; i < tries; i++) {
            await outOfPit();
            if (COURSE === 'wild' && !inWildCourse()) {
                for (let k = 0; k < 15 && !(await h.walk({ x: 2998, z: 3916 }, 'wild course door', 1)); k++);
                await sdk.sendInteractLoc(2998, 3917, 2309, 1);
                await sdk.waitForCondition(() => inWildCourse(), 20_000).catch(() => {});
            }
            if (await h.walk(course.start, `${COURSE} course`, 4)) return;
            for (const [j, pt] of (course.route ?? []).entries()) {
                await h.walk(pt, `${COURSE} route ${j}`, 2);
                const gate = sdk.findNearbyLoc(/^gate$/i);
                if (j === 0 && gate && gate.distance <= 4 && gate.options.some(o => /open/i.test(o))) await bot.interactLoc(gate, /open/i);
            }
        }
    };
    if (COURSE === 'wild' && (h.has(/^coins$/i) || h.count(FOOD) < 10)) await bank();
    await toStart(8);

    const end = Date.now() + MINUTES * 60_000;
    let laps = 0, fails = 0;
    while (agility().baseLevel < TARGET && Date.now() < end && fails < 10) {
        let lapOk = true;
        for (const [name, op, raw] of course.steps) {
            if (me().hp < 50 && h.has(FOOD)) await bot.eatFood(FOOD);
            if (COURSE === 'wild' && me().hp < 50 && !h.has(FOOD)) { await outOfPit(); await bank(); lapOk = false; break; }
            const p = me();
            const loc = (await sdk.scanNearbyLocs(20))
                .filter(l => name.test(l.name) && l.options.some(o => op.test(o)) && l.level === p.level)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!loc && !raw) { console.log(`no ${name} near ${h.pos()}`); lapOk = false; break; }
            const xp = agility().experience;
            if (loc) await bot.interactLoc(loc, op);
            else await sdk.sendInteractLoc(raw!.x, raw!.z, raw!.id, 1);
            await sdk.waitForCondition(() => agility().experience > xp, 20_000).catch(() => {});
            if (agility().experience <= xp) { console.log(`${name} gave no xp at ${h.pos()}`); lapOk = false; break; }
        }
        if (lapOk) { laps++; fails = 0; } else {
            fails++;
            await toStart(3);
        }
        if (laps % 5 === 0 && lapOk) console.log(`  ${laps} laps: agility ${agility().baseLevel}, hp ${sdk.getState()!.player.hp}, food ${h.count(FOOD)}`);
    }
    console.log(`done: agility ${start.level} -> ${agility().baseLevel} (+${agility().experience - start.xp} xp), ${laps} laps, ${fails} fails`);
}, { timeout: (MINUTES + 30) * 60_000 });
