import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// White wolves on the mountain killed samfish at combat 3. This gets enough levels to survive the crossing.
//   STEP=cows   kill Lumbridge cows, training the lowest of Attack/Strength/Defence until all reach GOAL (default 30)
//   STEP=thieve pickpocket Lumbridge men until COINS gp (default 150), for nets/harpoon/food
const STEP = process.env.STEP ?? 'cows';
const GOAL = Number(process.env.GOAL ?? 30);
const COINS = Number(process.env.COINS ?? 150);
const FIELD = { x: 3253, z: 3285 };

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1;
    const SK = ['Attack', 'Strength', 'Defence'];
    const line = () => `${SK.map(s => `${s} ${lvl(s)}`).join(' ')} HP ${sdk.getState()!.player.hp}/${lvl('Hitpoints')} coins ${h.count(/^coins$/i)}`;

    for (const w of sdk.getInventory().filter(i => /bronze sword|wooden shield/i.test(i.name))) await bot.equipItem(w);

    if (STEP === 'cows') {
        if (SK.every(s => lvl(s) >= GOAL)) return console.log('COWS skipped');
        await h.walk(FIELD, 'cow field');
        let kills = 0;
        while (SK.some(s => lvl(s) < GOAL)) {
            const want = SK.reduce((a, b) => lvl(b) < lvl(a) ? b : a);
            const style = sdk.getState()?.combatStyle?.styles.find(c => c.trainsSkills.includes(want as any) && c.trainsSkills.length === 1);
            if (style && sdk.getState()!.combatStyle!.currentStyle !== style.index) await sdk.sendSetCombatStyle(style.index);
            const cow = sdk.getNearbyNpcs().filter(n => /^cow$/i.test(n.name) && n.reachable !== false && !n.inCombat)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!cow) { await h.walk(FIELD, 'cow field'); await sdk.waitForTicks(3); continue; }
            const r = await bot.attack(cow);
            if (!r.success) { await sdk.waitForTicks(2); continue; }
            await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === cow.index && n.hp !== 0) || !s.player.combat.inCombat, 30_000).catch(() => {});
            await sdk.waitForTicks(2);
            if (++kills % 10 === 0) console.log(`kills ${kills} | ${line()}`);
        }
        console.log(`COWS DONE | ${line()}`);
    } else {
        // Skip once we've moved on to Catherby (x < 3000) or already own the tools.
        if (sdk.getState()!.player.worldX < 3000 || h.has(/^harpoon$/i)) return console.log('THIEVE skipped');
        await h.walk({ x: 3222, z: 3218 }, 'lumbridge');
        while (h.count(/^coins$/i) < COINS) {
            if (sdk.getState()!.player.hp < 4) { const f = sdk.getInventory().find(i => /shrimps|bread|beef|meat/i.test(i.name)); if (f) await bot.eatFood(f); else { await sdk.waitForTicks(30); } }
            const r = await bot.pickpocketNpc(/^man$/i);
            if (!r.success) await sdk.waitForTicks(3);
        }
        console.log(`THIEVE DONE | ${line()} Thieving ${lvl('Thieving')}`);
    }
}, { timeout: 60 * 60_000 });
