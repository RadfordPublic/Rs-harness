import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Trains Attack/Strength/Defence on Lumbridge cows (adapted from sam's cow_farm.ts):
// always the lowest of the three, until each reaches TARGET (default 30). Buries the bones
// (Prayer xp) and leaves hides/beef. Rests when HP is low (cows hit 1).
//   TARGET=30 MAX_MINUTES=60 bun --env-file=bots/samherb/bot.env bots/samherb/cow_train.ts
const TARGET = Number(process.env.TARGET ?? 30);
const MAX_MINUTES = Number(process.env.MAX_MINUTES ?? 60);
const FIELD = { x: 3253, z: 3285 };
const GATE = { x: 3253, z: 3266 };
const SKILLS = ['Attack', 'Strength', 'Defence'] as const;
const inPen = (x: number, z: number) => x >= 3242 && x <= 3265 && z >= 3255 && z <= 3298;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1;
    const xp = (s: string) => sdk.getSkill(s)?.experience ?? 0;
    const combatXp = () => SKILLS.reduce((n, s) => n + xp(s), 0);
    const me = () => sdk.getState()!.player;
    const hp = () => me().hp;
    let kills = 0, buried = 0;
    const report = () => `kills ${kills} | ${SKILLS.map(s => `${s[0]}${lvl(s)}`).join(' ')} HP ${hp()}/${lvl('Hitpoints')} Pray ${lvl('Prayer')} | buried ${buried}`;
    const deadline = Date.now() + MAX_MINUTES * 60_000;

    async function walkPath(path: { x: number; z: number }[]) {
        for (const pt of path) for (let i = 0; i < 3; i++) {
            if ((await bot.walkTo(pt.x, pt.z, 3)).success) break;
            const gate = sdk.getState()!.nearbyLocs.find(l => /gate/i.test(l.name) && l.optionsWithIndex.some(o => /^open$/i.test(o.text)));
            if (gate) await bot.openDoor(gate);
        }
    }
    async function buryBones() {
        for (const b of sdk.getInventory().filter(i => /^bones$/i.test(i.name))) {
            const opt = b.optionsWithIndex.find(o => /bury/i.test(o.text));
            if (!opt) continue;
            const before = xp('Prayer');
            await sdk.sendUseItem(b.slot, opt.opIndex);
            await sdk.waitForCondition(() => xp('Prayer') > before, 4_000).catch(() => {});
            if (xp('Prayer') > before) buried++;
        }
    }
    async function loot(x: number, z: number) {
        const near = (g: { x: number; z: number; name: string }) => /^bones$/i.test(g.name) && Math.abs(g.x - x) <= 1 && Math.abs(g.z - z) <= 1;
        await sdk.waitForCondition(s => s.groundItems.some(near), 4_000).catch(() => {});
        const item = sdk.getState()!.groundItems.find(near);
        if (item && h.freeSlots() > 0) { await bot.pickupItem(item); await buryBones(); }
    }
    async function pickStyle() {
        const skill = [...SKILLS].sort((a, b) => lvl(a) - lvl(b))[0];
        const cs = sdk.getState()?.combatStyle;
        const style = cs?.styles.find(c => c.trainsSkills.includes(skill));
        if (style && cs?.currentStyle !== style.index) { await sdk.sendSetCombatStyle(style.index); await sdk.waitForTicks(1); }
    }

    await bot.closeInterface();
    for (const re of [/^bronze sword$/i, /^wooden shield$/i]) if (sdk.findInventoryItem(re)) await bot.equipItem(re);
    // Junk that would fill the bag: drop the starter food leftovers? keep; only drop hides/beef if picked.
    console.log('start:', report());
    if (!inPen(me().worldX, me().worldZ)) await walkPath([GATE, FIELD]);

    let misses = 0;
    while (SKILLS.some(s => lvl(s) < TARGET) && Date.now() < deadline && misses < 30) {
        if (me().isDead) { await sdk.waitForCondition(s => !s.player.isDead, 30_000).catch(() => {}); await walkPath([GATE, FIELD]); continue; }
        if (hp() <= 3) { console.log('HP low, resting'); await sdk.waitForCondition(() => hp() >= lvl('Hitpoints') - 1, 180_000).catch(() => {}); continue; }
        if (!inPen(me().worldX, me().worldZ)) { await walkPath([GATE, FIELD]); continue; }
        await pickStyle();
        const cow = sdk.getNearbyNpcs()
            .filter(n => /^cow$/i.test(n.name) && inPen(n.x, n.z) && !n.inCombat && n.hp !== 0)
            .sort((a, b) => a.distance - b.distance)[0];
        if (!cow) { misses++; await sdk.waitForTicks(3); continue; }
        const xp0 = combatXp();
        if (!(await bot.attack(cow)).success) { misses++; await sdk.waitForTicks(1); continue; }
        let tx = cow.x, tz = cow.z;
        await sdk.waitForCondition(s => {
            const c = s.nearbyNpcs.find(n => n.index === cow.index);
            if (c && c.hp !== 0) { tx = c.x; tz = c.z; return false; }
            return true;
        }, 60_000).catch(() => {});
        if (combatXp() - xp0 >= 4 * 8 * 0.6) {
            kills++; misses = 0;
            await loot(tx, tz);
            if (kills % 10 === 0) console.log(report());
        }
    }
    console.log(SKILLS.every(s => lvl(s) >= TARGET) ? 'TARGET REACHED' : 'stopped', report());
}, { timeout: (MAX_MINUTES + 5) * 60_000 });
