import { runScript } from '../../sdk/runner';
import { helpers, inDesert as desert, type Pt } from '../shared/lib';
import { recordTrip } from '../shared/trip';
import { morytania } from '../shared/morytania';
import { DOCKS, sail } from '../shared/ship';
import { BANKS, DUNGEONS, GEAR, parseTask, PLACES, type Place } from '../shared/slayer_tasks';

// One Slayer task from start to finish: read the enchanted gem, get a task from Vannaka if there is none (Turael swaps
// one we can't do), then bank and hunt until it's done. slayer_loop.sh repeats it to 99. LEVEL=85 hunts the whip from there instead;
// GOAL=shield keeps hunting the same demons until the shield left half drops (1 in about 17,500), banking whips on the way.
// GOAL=clue hunts hellhounds until a hard clue drops; needs the dusty key and prayer potions.
// Any bot can run it: progress goes in its own folder.
//   bun --env-file=bots/sam/bot.env bots/sam/slayer.ts        STEP=task only shows or fetches the task, STEP=home only walks out to the surface
const STEP = process.env.STEP ?? 'run';
const SHIELD_HUNT = process.env.GOAL === 'shield', CLUE_HUNT = process.env.GOAL === 'clue';   // clue: hellhounds, 1 in 64 for a hard clue
const LEVEL = Number(process.env.LEVEL ?? (SHIELD_HUNT ? 85 : 99));   // 85: abyssal demons
let FOOD = Number(process.env.FOOD ?? 18);
const EAT_AT = 55, LEAVE_FOOD = 5;

const VANNAKA: Pt = { x: 3147, z: 9914 }, TURAEL: Pt = { x: 2931, z: 3536 }, NED: Pt = { x: 3099, z: 3258 };
const ROPE = /^rope$/i, PASS = /^shantay pass$/i;
const FOOD_RE = /^shark$/i, GEM = /^enchanted gem$/i, KEY = /^dusty key$/i, PRIZE = CLUE_HUNT ? /^clue scroll$/i : SHIELD_HUNT ? /^shield left half$/i : /^abyssal whip$/i, COINS = /^coins$/i;
const SHIELD = /^(dragonfire|anti-dragon) shield$/i, HELM = /^(rune full|dragon med) helm$/i, AMULET = /^amulet of strength$/i, POT = /^prayer potion\([1-4]\)$/i, BOOSTS = [/^super attack\(\d\)$/i, /^super strength\(\d\)$/i];
const LOOT = /^(clue scroll|half of a key|shield left half|dragon (?!bones).*|dragonstone|abyssal whip|granite .*|mystic .*|rune (?!essence).*|(nature|law|death|blood|chaos) rune|runite bar|adamantite bar|uncut .*|dragon ?hide|dragon bones)$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const rec = recordTrip(sdk, `${import.meta.dir}/../${process.env.BOT_USERNAME}/trips_progress.json`, FOOD_RE);
    const mory = morytania(bot, sdk);
    const me = () => sdk.getState()!.player!;
    const slayer = () => sdk.getSkill('Slayer')!;
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;   // tiles, like walkTo
    const underground = () => me().worldZ > 6000;
    const worn = (re: RegExp) => sdk.getEquipment().some(e => re.test(e.name));
    // Karamja: everything south of Musa Point's dock.
    const onKaramja = () => !underground() && me().worldX > 2740 && me().worldX < 2970 && me().worldZ < 3190;
    let eating = false;
    async function eat() {
        if (eating || me().isDead || me().hp >= EAT_AT || !h.has(FOOD_RE)) return;
        const hp = me().hp;
        eating = true;
        try { await bot.eatFood(FOOD_RE); } finally { eating = false; }
        rec.note('eat', `Down to ${hp} health. Ate a shark, ${h.count(FOOD_RE)} left.`);
    }

    // The 30gp ship between Port Sarim and Musa Point.
    async function crossSea(toKaramja: boolean) {
        const dock = toKaramja ? DOCKS.sarim : DOCKS.musa;
        rec.note('travel', toKaramja ? 'Taking the boat to Karamja.' : 'Taking the boat back to the mainland.');
        await go(dock, 'the ship', 3);
        await sail(bot, sdk, dock);
    }

    async function go(t: Pt, label: string, d = 4) {   // walkTo gives up after 2 minutes, so keep going from there
        const snack = setInterval(() => void eat().catch(() => {}), 1_200);   // things hit him on the way too
        try { for (let i = 0; i < 12 && !near(t, d); i++) await h.walk(t, label, Math.max(0, d - 1)); }   // h.walk pays the Al Kharid toll
        finally { clearInterval(snack); }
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

    // The Slayer Tower: the front stairs join the ground and first floors, the west ones the first and second.
    async function floor(to: number) {
        for (let i = 0; i < 8 && me().level !== to; i++) {
            const from = me().level;
            await go(from === 0 ? { x: 3438, z: 3538 } : from === 2 ? { x: 3417, z: 3541 } : to === 2 ? { x: 3415, z: 3543 } : { x: 3433, z: 3538 }, 'the tower stairs');
            const s = (await sdk.scanNearbyLocs(8)).filter(l => /^staircase$/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
            if (s) await bot.interactLoc(s, 1);
            await sdk.waitForCondition(() => me().level !== from, 6_000).catch(() => {});
        }
        if (me().level !== to) throw new Error(`stuck: the tower stairs at ${h.pos()}`);
    }

    // The kalphite hive: a rope from Ned, a pass from Shantay, through his gate and down the hole. The rope stays there.
    const inHive = () => underground() && me().worldX > 3450 && me().worldZ < 9540;
    const inDesert = () => desert({ x: me().worldX, z: me().worldZ });
    async function hive(goIn: boolean) {
        const use = async (name: RegExp, op: RegExp, ok: () => boolean, before?: () => Promise<unknown>) => {
            for (let i = 0; i < 5 && !ok(); i++) {
                await before?.();
                const l = (await sdk.scanNearbyLocs(8)).filter(l => name.test(l.name) && l.optionsWithIndex.some(o => op.test(o.text))).sort((a, b) => a.distance - b.distance)[0];
                if (l) await bot.interactLoc(l, op);
                await sdk.waitForCondition(s => ok() || s.dialog.isOpen, 6_000).catch(() => {});
                await h.chat([/doesn't scare me/i]);
                await sdk.waitForCondition(ok, 4_000).catch(() => {});
            }
            if (!ok()) { await h.scan(`no way past ${name}`); throw new Error(`stuck: ${name} at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`); }
        };
        const gate = /^shantay pass$/i, doorway = /^(go|walk|pass)-?\s?through$/i;
        if (!goIn) {
            rec.note('travel', 'Climbing out of the hive and leaving the desert.');
            if (inHive()) { await go({ x: 3483, z: 9510 }, 'the rope out'); await use(/^rope$/i, /climb-up/i, () => !underground()); }
            await go({ x: 3304, z: 3114 }, 'the desert side of the pass');
            return use(gate, doorway, () => !inDesert());
        }
        if (!h.has(ROPE)) { await go(NED, 'Ned'); await h.talk(/^ned$/i, [/i would like some rope/i, /please sell me some rope/i]); }
        if (!h.has(ROPE)) throw new Error('stuck: no rope from Ned');
        rec.note('travel', 'Bought a rope. Off to the desert.');
        await go({ x: 3304, z: 3121 }, 'Shantay');
        if (!h.has(PASS) && (await bot.openShop(/^shantay$/i)).success) { await bot.buyFromShop(PASS, 1); await bot.closeShop(); }
        if (!h.has(PASS)) throw new Error('stuck: no pass from Shantay');
        await use(gate, doorway, inDesert);
        await go({ x: 3227, z: 3111 }, 'the hive entrance');
        await use(/^tunnel entrance$/i, /climb-down/i, underground, async () => {
            const hole = (await sdk.scanNearbyLocs(8)).find(l => /^tunnel entrance$/i.test(l.name));
            if (hole && !hole.optionsWithIndex.some(o => /climb-down/i.test(o.text)) && h.has(ROPE)) { await bot.useItemOnLoc(ROPE, hole); await sdk.waitForTicks(3); }
        });
    }

    let beyondGate = false;
    async function leave() {
        if (onKaramja()) return crossSea(false);
        if (inHive() || inDesert()) return hive(false);
        if (mory.there() || mory.below()) {
            await floor(0);
            rec.note('travel', 'Heading back under the river, out of Morytania.');
            return mory.cross(false);
        }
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

    async function bank(where: Pt, gear?: RegExp, key = false) {
        if (where !== BANKS.canifis) await leave();
        else if (me().level > 0) await floor(0);
        else if (!mory.there()) { await leave(); rec.note('travel', 'Going under the river into Morytania.'); await mory.cross(true); }
        // A mirror shield replaces the shield; earmuffs and nose pegs replace the helm.
        const wear = [gear === GEAR.mirror ? gear : SHIELD, gear && gear !== GEAR.mirror ? gear : HELM, AMULET];
        await go(where, 'bank');
        await bot.deactivateAllPrayers();
        const o = await bot.openBank();
        if (!o.success) throw new Error(`stuck: bank won't open: ${o.message}`);
        // Once per kind: 18 sharks are 18 slots, and one deposit takes them all.
        for (const id of new Set(sdk.getInventory().filter(i => !GEM.test(i.name)).map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
        await bot.withdrawItem(COINS, 6000).catch(() => {});   // the ship, a new gem or a mirror shield (5,000)
        for (const w of wear) if (!worn(w) && sdk.getBankItems().some(i => w.test(i.name))) await bot.withdrawItem(w, 1);
        if (!h.has(GEM) && sdk.getBankItems().some(i => GEM.test(i.name))) await bot.withdrawItem(GEM, 1);
        if (key && sdk.getBankItems().some(i => KEY.test(i.name))) await bot.withdrawItem(KEY, 1);
        await bot.withdrawItem(FOOD_RE, FOOD).catch(() => {});
        for (const dose of [3, 2, 1]) if (h.count(POT) < pots) await bot.withdrawItem(new RegExp(`^prayer potion\\(${dose}\\)$`, 'i'), pots - h.count(POT)).catch(() => {});
        if (pots && !h.has(POT)) throw new Error('not going: out of prayer potions');
        if (pots) for (const re of BOOSTS) if (sdk.getBankItems().some(i => re.test(i.name))) await bot.withdrawItem(re, 3);
        const left = sdk.getBankItems().find(i => FOOD_RE.test(i.name))?.count ?? 0;
        await bot.closeBank();
        for (const w of wear) if (h.has(w)) await bot.equipItem(w);
        // Each sip gives about 19 levels, up to 19 over the top, and undoes any drain.
        for (const [i, skill] of (['Attack', 'Strength'] as const).entries()) for (let n = 0; pots && n < 8 && sdk.getSkill(skill)!.level < sdk.getSkill(skill)!.baseLevel + 12; n++) {
            const pot = sdk.findInventoryItem(BOOSTS[i]!);
            if (!pot) break;
            await sdk.sendUseItem(pot.slot, 1); await sdk.waitForTicks(3);
        }
        rec.note('bank', `At the bank: packed ${h.count(FOOD_RE)} sharks. ${left.toLocaleString('en-US')} still in the vault.`);
        console.log(`banked | food ${h.count(FOOD_RE)}, sharks in bank ${left}${pots ? ` | attack ${sdk.getSkill('Attack')!.level} strength ${sdk.getSkill('Strength')!.level}` : ''}`);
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
        if (t) rec.note('task', `${master} says: kill ${t.left} ${t.name}.`);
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
            if (r.success) { rec.note('loot', `Picked up ${g.name}.`); if (!/bones|hide|(nature|law|death|blood|chaos) rune/i.test(g.name)) console.log(`loot: ${g.name}`); }
            else skip.add(`${g.id},${g.x},${g.z}`);
        }
    }

    // Kills until the task is done or it's time to bank. Every kill that counts gives Slayer XP.
    // Without a task (the whip) there is no XP, so a kill is one seen dying.
    // Protect from Melee stops every hit from the demons; a potion when the points run low.
    let pots = 0;
    async function pray() {
        const p = sdk.getPrayerState();
        if (!p) return;
        const pot = sdk.getInventory().filter(i => POT.test(i.name)).sort((a, b) => a.name.localeCompare(b.name))[0];
        if (p.prayerPoints < 25 && pot) { await sdk.sendUseItem(pot.slot, 1); await sdk.waitForTicks(3); }
        await bot.activatePrayer('protect_from_melee');
    }
    let kills = 0;
    async function hunt(p: Place, left: number, task = true) {
        let idle = 0;
        kills = 0;
        while (kills < left) {
            if (h.has(PRIZE)) return 'prize';
            if (!task) { await pray(); if (!h.has(POT) && sdk.getPrayerState()!.prayerPoints < 10) return 'prayer low'; }
            if (me().isDead) return 'dead';
            await eat();
            if (h.count(FOOD_RE) <= LEAVE_FOOD) return 'food low';
            const t = sdk.getNearbyNpcs().filter(n => p.npc.test(n.name) && n.optionsWithIndex.some(o => /attack/i.test(o.text)) && n.hp !== 0 && n.reachable !== false && n.distance <= 15)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!t) {
                if (++idle > 40) return 'no targets';
                if (!near(p.at, 6)) await bot.walkTo(p.at.x, p.at.z, 3); else await sdk.waitForTicks(4);
                continue;
            }
            const xp = slayer().experience;
            if (!(await bot.attack(t)).success) { idle++; await sdk.waitForTicks(2); continue; }
            let at: Pt = { x: t.x, z: t.z }, died = false;
            // Abyssal demons teleport themselves and sam apart, which ends the fight: look again every few seconds.
            let gone = 0;
            await sdk.waitForCondition(s => {
                const n = s.nearbyNpcs.find(n => n.index === t.index);
                if (n) at = { x: n.x, z: n.z };
                if (n?.hp === 0 || n?.healthPercent === 0) died = true;
                return !n || n.hp === 0 || s.player!.hp < EAT_AT || !task && (s.player!.combat.targetIndex === t.index ? (gone = 0) : ++gone) > 8 || slayer().experience > xp;
            }, 60_000).catch(() => {});
            await sdk.waitForCondition(() => slayer().experience > xp, 2_500).catch(() => {});
            if (task ? slayer().experience === xp : !died) { if (task) idle++; else await loot(at); continue; }   // still fighting (ate mid-fight), or someone else's kill
            idle = 0; kills++;
            rec.note('kill', `${t.name} down.${task ? ` ${left - kills} to go.` : ''}`);
            if (kills % 10 === 0) console.log(`${kills} kills${task ? `, ${left - kills} to go` : ''} | Slayer ${slayer().baseLevel} | hp ${me().hp} food ${h.count(FOOD_RE)}`);
            await sdk.waitForTicks(2);
            await loot(at);
        }
        return 'task done';
    }

    let outcome = 'stopped';
    const from = slayer().baseLevel;
    try { await round(); } finally { rec.stop(`${outcome}. Slayer ${from} to ${slayer().baseLevel}.`); }

    async function buyGear(kind: keyof typeof GEAR) {
        const gear = GEAR[kind];
        await leave();
        await go(TURAEL, 'Turael');
        if ((await bot.openShop(/^turael$/i)).success) { await bot.buyFromShop(gear, 1); await bot.closeShop(); }
        await bot.equipItem(gear);
        if (!worn(gear)) throw new Error(`not going: no ${kind} worn`);
        rec.note('bank', { mirror: 'Bought a mirror shield, so nothing can stare back.', earmuffs: 'Bought earmuffs. Banshees scream.', peg: 'Bought a nose peg. Specters stink.' }[kind]);
    }

    // Past LEVEL: abyssal demons for the whip (1 in 512), without a task, for 3 hours a round.
    async function whip() {
        const p = PLACES[CLUE_HUNT ? 'hellhounds' : 'abyssal demons']!, end = Date.now() + 3 * 3_600_000;
        rec.title(CLUE_HUNT ? 'a hard clue' : SHIELD_HUNT ? 'the shield left half' : 'the abyssal whip');
        FOOD = 8; pots = 8;
        let total = 0;
        // The way up passes aberrant specters: without a nose peg every hit takes 14 health and a fifth of sam's Attack and Strength.
        const rest = () => CLUE_HUNT ? bank(BANKS.falador, undefined, true) : bank(BANKS.canifis, GEAR.peg);
        await rest();
        if (!CLUE_HUNT && !worn(GEAR.peg)) { await buyGear('peg'); if (STEP !== 'gear') await bank(BANKS.canifis, GEAR.peg); }
        if (STEP === 'gear') { console.log('done: nose peg worn'); return; }
        for (let trip = 1; Date.now() < end; trip++) {
            if (CLUE_HUNT) { await enter('taverley'); await throughGate(); } else await floor(2);
            await go(p.at, p.npc.source, 8);
            const why = await hunt(p, Infinity, false);
            total += kills;
            console.log(`trip ${trip} over: ${why} | ${kills} ${CLUE_HUNT ? 'hellhounds' : 'abyssal demons'}, ${total} this round | hp ${me().hp} food ${h.count(FOOD_RE)}`);
            outcome = why === 'prize' ? 'Got it' : why === 'dead' ? 'Died' : 'Not yet';
            if (why === 'dead') return;
            if (why === 'no targets') throw new Error(`stuck: nothing to hunt at ${h.pos()}`);
            await rest();
            if (why === 'prize') { console.log(`done: ${PRIZE.source} reached`); return; }
        }
        console.log('done: not dropped yet');
    }

    async function throughGate() {
        if (!h.has(KEY)) throw new Error('not going: no dusty key (STEP=key bots/sam/black_dragons.ts)');
        if (!(await h.dustyGate(true))) throw new Error('stuck: could not cross the dusty key gate');
        beyondGate = true;
    }

    async function round() {
        if (STEP === 'home') { beyondGate = h.has(KEY); await leave(); console.log(`done: out at ${h.pos()}`); return; }
        await bot.closeInterface();
        if (CLUE_HUNT || slayer().baseLevel >= LEVEL && LEVEL < 99) return whip();
        if (slayer().baseLevel >= 99) { console.log('done: Slayer 99 reached'); return; }
        if (me().combat?.inCombat) await leave();   // the gem can't be read under attack
        let task = await readTask() ?? await fetchTask('Vannaka');
        if (task && !PLACES[task.name]) { console.log(`no place for ${task.name}: swapping at Turael`); rec.note('task', `No idea how to do ${task.name}. Asking Turael for something easier.`); task = await fetchTask('Turael'); }
        if (!task || !PLACES[task.name]) throw new Error(`stuck: no place for ${task?.name ?? 'no task'}`);
        if (STEP === 'task') { console.log(`done: task is ${task.left} ${task.name}`); return; }

        const p = PLACES[task.name]!;
        rec.title(`${task.left} ${task.name}`);
        const home = BANKS[p.dungeon ? DUNGEONS[p.dungeon].bank : p.bank ?? (p.morytania ? 'canifis' : 'falador')], gear = p.gear && GEAR[p.gear];
        for (let trip = 1; task && trip <= 15; trip++) {
            console.log(`trip ${trip}: ${task.left} ${task.name}`);
            if (trip === 1) await bank(home, gear, p.gate);
            if (gear && !worn(gear)) await buyGear(p.gear!);
            if (p.boat) await crossSea(true);
            if (p.hive) await hive(true);
            if (p.morytania) await mory.cross(true);
            if (p.floor) await floor(p.floor);
            if (/dragon/i.test(task.name) && !worn(SHIELD)) throw new Error('not going: no anti-dragon shield worn');
            if (p.dungeon) await enter(p.dungeon);
            if (p.gate) await throughGate();
            await go(p.at, task.name, 8);
            rec.note('travel', `Found the ${task.name}.`);
            const why = await hunt(p, task.left);
            rec.note('leave', { 'food low': `Only ${h.count(FOOD_RE)} sharks left. Going back to the bank.`, 'task done': 'Task finished!', 'no targets': 'Nothing left to fight here.', dead: 'Died.', prize: 'Got it!', 'prayer low': 'Out of prayer potions. Going back to the bank.' }[why]);
            outcome = why === 'task done' ? 'Task finished' : why === 'dead' ? 'Died' : 'Stopped';
            console.log(`trip ${trip} over: ${why} | Slayer ${slayer().baseLevel} (${Math.round(slayer().experience)} xp) hp ${me().hp} food ${h.count(FOOD_RE)}`);
            if (why === 'dead') return;
            if (why === 'no targets') throw new Error(`stuck: nothing to hunt at ${h.pos()}`);
            await bank(home, gear, p.gate);   // a hit closes the gem's dialog, so read it at the bank
            task = await readTask();
        }
        console.log(`done: ${task ? `${task.left} ${task.name} left` : 'task finished'} | Slayer ${slayer().baseLevel} (${Math.round(slayer().experience)} xp)`);
    }
}, { timeout: 4 * 60 * 60_000 });
