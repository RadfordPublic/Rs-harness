import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../shared/lib';
import { BANKS, DUNGEONS, parseTask, PLACES, type Place } from '../shared/slayer_tasks';

// One Slayer task from start to finish: read the enchanted gem, get a task from Vannaka if there is none (Turael swaps
// one we can't do), then bank and hunt until it's done. slayer_loop.sh repeats it to LEVEL.
//   bun --env-file=bots/sam/bot.env bots/sam/slayer.ts        STEP=task only shows or fetches the task
const STEP = process.env.STEP ?? 'run';
const LEVEL = Number(process.env.LEVEL ?? 85);   // abyssal demons
const FOOD = Number(process.env.FOOD ?? 18);
const EAT_AT = 55, LEAVE_FOOD = 3;

const VANNAKA: Pt = { x: 3147, z: 9914 }, TURAEL: Pt = { x: 2931, z: 3536 };
const FOOD_RE = /^shark$/i, GEM = /^enchanted gem$/i, KEY = /^dusty key$/i, COINS = /^coins$/i;
const SHIELD = /^(dragonfire|anti-dragon) shield$/i;
const LOOT = /^(clue scroll|half of a key|shield left half|dragon (?!bones).*|dragonstone|abyssal whip|granite .*|mystic .*|rune (?!essence).*|(nature|law|death|blood|chaos) rune|runite bar|adamantite bar|uncut .*|dragon ?hide|dragon bones)$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player!;
    const slayer = () => sdk.getSkill('Slayer')!;
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;   // tiles, like walkTo
    const underground = () => me().worldZ > 6000;
    const eat = async () => { if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE); };

    async function go(t: Pt, label: string, d = 4) {   // walkTo gives up after 2 minutes, so keep going from there
        for (let i = 0; i < 12 && !near(t, d); i++) { await eat(); await bot.walkTo(t.x, t.z, Math.max(0, d - 1)); }
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }

    async function enter(d: keyof typeof DUNGEONS) {
        const { down, up } = DUNGEONS[d];
        await go(down, `${d} entrance`);
        for (let i = 0; i < 5 && !underground(); i++) {   // a closed trapdoor takes two goes: open, then climb
            const loc = (await sdk.scanNearbyLocs(6)).filter(l => /^(ladder|trapdoor|cave entrance)$/i.test(l.name))
                .sort((a, b) => a.distance - b.distance)[0];
            if (!loc) break;
            await bot.interactLoc(loc, loc.optionsWithIndex.find(o => /climb/i.test(o.text))?.opIndex ?? 1);
            await sdk.waitForCondition(underground, 6_000).catch(() => {});
        }
        if (!near(up, 12)) { await h.scan(`no way into ${d}`); throw new Error(`stuck: could not enter ${d} at ${h.pos()}`); }
    }

    async function leave() {
        if (!underground()) return;
        if (me().worldX < 2924 && near({ x: 2880, z: 9820 }, 60) && !near(DUNGEONS.taverley.up, 12) && beyondGate) await h.dustyGate(false);
        const { up } = Object.values(DUNGEONS).sort((a, b) => Math.hypot(me().worldX - a.up.x, me().worldZ - a.up.z) - Math.hypot(me().worldX - b.up.x, me().worldZ - b.up.z))[0]!;
        await go(up, 'the way out');
        for (let i = 0; i < 4 && underground(); i++) {
            const loc = (await sdk.scanNearbyLocs(8)).filter(l => /^(ladder|tunnel)$/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
            if (!loc) break;
            await bot.interactLoc(loc, loc.optionsWithIndex.find(o => /climb-up/i.test(o.text))?.opIndex ?? 1);
            await sdk.waitForCondition(() => !underground(), 6_000).catch(() => {});
        }
        if (underground()) { await h.scan('no way out'); throw new Error(`stuck: underground at ${h.pos()}`); }
        beyondGate = false;
    }
    let beyondGate = false;

    async function bank(where: Pt) {
        await leave();
        await go(where, 'bank');
        const o = await bot.openBank();
        if (!o.success) throw new Error(`stuck: bank won't open: ${o.message}`);
        for (const it of sdk.getInventory().filter(i => !GEM.test(i.name))) await bot.depositItem(it, -1);
        await bot.withdrawItem(COINS, 100).catch(() => {});   // for a new gem
        if (sdk.getBankItems().some(i => KEY.test(i.name))) await bot.withdrawItem(KEY, 1);
        await bot.withdrawItem(FOOD_RE, FOOD).catch(() => {});
        const left = sdk.getBankItems().find(i => FOOD_RE.test(i.name))?.count ?? 0;
        await bot.closeBank();
        console.log(`banked | food ${h.count(FOOD_RE)}, sharks in bank ${left}`);
        if (h.count(FOOD_RE) < FOOD / 2) throw new Error('not enough food');
        for (let i = 0; i < 8 && me().hp < sdk.getSkill('Hitpoints')!.baseLevel - 20; i++) await bot.eatFood(FOOD_RE);
    }

    async function readTask() {
        const gem = sdk.findInventoryItem(GEM);
        if (!gem) return null;
        await sdk.sendUseItem(gem.slot, 1);
        await sdk.waitForCondition(s => s.dialog.isOpen, 5_000).catch(() => {});
        return parseTask(await h.chat([/how am i doing/i, /that's all/i]));
    }

    async function fetchTask(master: 'Vannaka' | 'Turael') {
        if (master === 'Vannaka') { await bank(BANKS.edgeville); await enter('edgeville'); await go(VANNAKA, 'Vannaka'); }
        else { await leave(); await go(TURAEL, 'Turael'); }
        const npc = new RegExp(`^${master}$`, 'i');
        // First visit: "Who are you?" -> "What's a slayer?" -> "Wow, can you teach me?". After that: "another assignment".
        await h.talk(npc, [/another assignment/i, /who are you/i, /what's a slayer/i, /can you teach me/i, /i'll take a task from you/i, /^yes, please/i, /okay, great/i]);
        if (!h.has(GEM)) {   // the first task comes with one; a lost one costs 1gp
            if ((await bot.openShop(npc)).success) { await bot.buyFromShop(GEM, 1); await bot.closeShop(); }
        }
        if (!h.has(GEM)) throw new Error('stuck: no enchanted gem');
        const t = await readTask();
        console.log(`${master}: ${t ? `${t.left} ${t.name}` : 'no task'}`);
        return t;
    }

    async function loot(at: Pt) {
        const skip = new Set<string>();
        for (let i = 0; i < 12; i++) {
            const g = sdk.getState()!.groundItems.find(g => LOOT.test(g.name) && Math.abs(g.x - at.x) <= 3 && Math.abs(g.z - at.z) <= 3 && !skip.has(`${g.id},${g.x},${g.z}`));
            if (!g) return;
            await eat();
            if (h.freeSlots() === 0) { if (!h.has(FOOD_RE)) return; await bot.eatFood(FOOD_RE); }
            const r = await bot.pickupItem(g);
            if (r.success) { if (!/bones|hide|(nature|law|death|blood|chaos) rune/i.test(g.name)) console.log(`loot: ${g.name}`); }
            else skip.add(`${g.id},${g.x},${g.z}`);
        }
    }

    // Kills until the task is done or it's time to bank. Every kill that counts gives Slayer XP.
    async function hunt(p: Place, left: number) {
        let kills = 0, idle = 0;
        while (kills < left) {
            if (me().isDead) return 'dead';
            await eat();
            if (h.count(FOOD_RE) <= LEAVE_FOOD) return 'food low';
            const t = sdk.getNearbyNpcs().filter(n => p.npc.test(n.name) && n.hp !== 0 && n.reachable !== false && n.distance <= 15)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!t) {
                if (++idle > 40) return 'no targets';
                if (!near(p.at, 6)) await bot.walkTo(p.at.x, p.at.z, 3); else await sdk.waitForTicks(4);
                continue;
            }
            const xp = slayer().experience;
            if (!(await bot.attack(t)).success) { idle++; await sdk.waitForTicks(2); continue; }
            let at: Pt = { x: t.x, z: t.z };
            await sdk.waitForCondition(s => {
                const n = s.nearbyNpcs.find(n => n.index === t.index);
                if (n) at = { x: n.x, z: n.z };
                return !n || n.hp === 0 || s.player!.hp < EAT_AT || slayer().experience > xp;
            }, 60_000).catch(() => {});
            await sdk.waitForCondition(() => slayer().experience > xp, 2_500).catch(() => {});
            if (slayer().experience === xp) { idle++; continue; }   // still fighting (ate mid-fight), or someone else's kill
            idle = 0; kills++;
            if (kills % 10 === 0) console.log(`${kills} kills, ${left - kills} to go | Slayer ${slayer().baseLevel} | hp ${me().hp} food ${h.count(FOOD_RE)}`);
            await sdk.waitForTicks(2);
            await loot(at);
        }
        return 'task done';
    }

    if (slayer().baseLevel >= LEVEL) { console.log(`done: Slayer ${slayer().baseLevel} reached`); return; }
    await bot.closeInterface();
    let task = await readTask() ?? await fetchTask('Vannaka');
    if (task && !PLACES[task.name]) { console.log(`no place for ${task.name}: swapping at Turael`); task = await fetchTask('Turael'); }
    if (!task || !PLACES[task.name]) throw new Error(`stuck: no place for ${task?.name ?? 'no task'}`);
    if (STEP === 'task') { console.log(`done: task is ${task.left} ${task.name}`); return; }

    const p = PLACES[task.name]!;
    const home = BANKS[p.dungeon ? DUNGEONS[p.dungeon].bank : p.bank ?? 'falador'];
    for (let trip = 1; task && trip <= 15; trip++) {
        console.log(`trip ${trip}: ${task.left} ${task.name}`);
        await bank(home);
        if (/dragon/i.test(task.name) && !sdk.getEquipment().some(e => SHIELD.test(e.name))) throw new Error('not going: no anti-dragon shield worn');
        if (p.dungeon) await enter(p.dungeon);
        if (p.gate) {
            if (!h.has(KEY)) throw new Error('not going: no dusty key (STEP=key bots/sam/black_dragons.ts)');
            if (!(await h.dustyGate(true))) throw new Error('stuck: could not cross the dusty key gate');
            beyondGate = true;
        }
        await go(p.at, task.name, 8);
        const why = await hunt(p, task.left);
        console.log(`trip ${trip} over: ${why} | Slayer ${slayer().baseLevel} (${Math.round(slayer().experience)} xp) hp ${me().hp} food ${h.count(FOOD_RE)}`);
        if (why === 'dead') return;
        if (why === 'no targets') throw new Error(`stuck: nothing to hunt at ${h.pos()}`);
        task = await readTask();
    }
    await bank(home);
    console.log(`done: ${task ? `${task.left} ${task.name} left` : 'task finished'} | Slayer ${slayer().baseLevel} (${Math.round(slayer().experience)} xp)`);
}, { timeout: 4 * 60 * 60_000 });
