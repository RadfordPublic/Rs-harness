import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';

// Thieving to TARGET on the Knights of Ardougne (East Ardougne market, 84.3 XP each, stuns hit for ~3).
// Walks from wherever sam is, takes sharks from the north Ardougne bank, eats under 50 HP, restocks there.
//   TARGET=99 MINUTES=60 bun --env-file=bots/sam/bot.env bots/sam/thieving.ts
const TARGET = Number(process.env.TARGET ?? 99);
const MINUTES = Number(process.env.MINUTES ?? 60);
const BANK = { x: 2615, z: 3332 };
const KNIGHTS = { x: 2652, z: 3318 };
const FOOD = /^shark$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const thieving = () => sdk.getSkill('Thieving')!;
    const far = async (t: { x: number; z: number }, label: string, tol = 3) => {
        for (let i = 0; i < 15 && !(await h.walk(t, label, tol)); i++);
    };
    const restock = async () => {
        await far(BANK, 'ardougne bank');
        if (!(await bot.openBank()).success) throw new Error(`ardougne bank won't open at ${h.pos()}`);
        for (const it of sdk.getInventory().filter(i => !/^coins$/i.test(i.name) && !FOOD.test(i.name))) await bot.depositItem(it, -1);
        const f = sdk.getBankItems().find(i => FOOD.test(i.name));
        if (!f) throw new Error('no sharks in the bank');
        await bot.withdrawItem(f, 20 - h.count(FOOD));
        await bot.closeBank();
    };

    if (sdk.getState()!.player.level > 0) await h.climb('down', /staircase|ladder/i);
    const start = { level: thieving().baseLevel, xp: thieving().experience };
    console.log(`start: thieving ${start.level}`);
    await restock();
    const end = Date.now() + MINUTES * 60_000;
    let tries = 0, ok = 0;
    while (thieving().baseLevel < TARGET && Date.now() < end) {
        if (sdk.getState()!.player.hp < 50) {
            if (!h.has(FOOD)) { await restock(); continue; }
            await bot.eatFood(FOOD);
            continue;
        }
        const knight = sdk.findNearbyNpc(/^knight of ardougne$/i, { reachable: true });
        if (!knight) { await far(KNIGHTS, 'knights'); await sdk.waitForTicks(3); continue; }
        const r = await bot.pickpocketNpc(knight);
        tries++; if (r.success) ok++;
        if (tries % 50 === 0) console.log(`  ${tries} tries, ${ok} ok: thieving ${thieving().baseLevel}, hp ${sdk.getState()!.player.hp}, food ${h.count(FOOD)}`);
    }
    console.log(`done: thieving ${start.level} -> ${thieving().baseLevel} (+${thieving().experience - start.xp} xp) after ${tries} tries, ${ok} ok | coins ${h.count(/^coins$/i)}`);
}, { timeout: (MINUTES + 30) * 60_000 });
