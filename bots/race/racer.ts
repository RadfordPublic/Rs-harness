import { existsSync, readFileSync } from 'fs';
import { runScript } from '../../sdk/runner';
import { askClaude } from '../shared/claude';
import { helpers, type Pt } from '../shared/lib';
import { DOCKS, sail } from '../shared/ship';
import { loadProgress, saveProgress } from '../shared/progress';
import { allowed, clean, MENU, type Job, type Pick } from './menu';

// One racer. Its own Claude model picks each job from menu.ts; this does the work, then asks again. Richest at the end wins.
// Started by race.sh. Everything is saved, so a restart carries on with the same clock.
//   MODEL=haiku HOURS=2 JOB_MINUTES=20 bun --env-file=bots/race2haiku/bot.env bots/race/racer.ts
const ME = process.env.BOT_USERNAME!, MODEL = process.env.MODEL!, HOURS = Number(process.env.HOURS ?? 24), JOB_MIN = Number(process.env.JOB_MINUTES ?? 60);
const file = (b: string) => `${import.meta.dir}/../${b}/race_progress.json`, RACERS = ['race2haiku', 'race2sonnet', 'race2opus'];
if (!RACERS.includes(ME) || !MODEL) throw new Error('usage: see the top of racer.ts');

export type Turn = Pick & { at: number; coins: number; result?: string };
export type Race = { model: string; start: number; end: number; banked: number; coins: number; deaths: number; levels: Record<string, number>; turns: Turn[]; wealth: [number, number][] };
const side = (p: Pt) => p.x < 2790 && p.z > 3240 ? 'ardougne' : p.x > 2740 && p.x < 2970 && p.z < (p.x < 2880 ? 3240 : 3190) ? 'karamja' : 'mainland';
const COINS = /^coins$/i, FOOD = /^(kebab|bread|shrimps)$/i, KEEP = /^(coins|kebab|bread|shrimps|bronze (axe|pickaxe|sword|dagger)|wooden shield)$/i, LOOT = /^(coins|feather|cowhide|bronze .*|iron .*|steel .*)$/i;
const BANKS: Pt[] = [{ x: 3092, z: 3243 }, { x: 3185, z: 3438 }, { x: 3253, z: 3420 }, { x: 3012, z: 3355 }, { x: 2945, z: 3369 }, { x: 2615, z: 3332 }, { x: 2655, z: 3286 }], KHARID_BANK = { x: 3270, z: 3166 };
const LOCS = new Map([...readFileSync(`${import.meta.dir}/../../server/content/pack/loc.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)].map(m => [Number(m[1]), m[2]!]));
const SCHEMA = { type: 'object', required: ['job', 'reason', 'diary'], properties: { job: { type: 'string' }, reason: { type: 'string' }, diary: { type: 'string' } } };

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), now = Date.now();
    const p = loadProgress<Race>(file(ME), { model: MODEL, start: now, end: now + HOURS * 3_600_000, banked: 0, coins: 0, deaths: 0, levels: {}, turns: [], wealth: [] });
    const me = () => sdk.getState()!.player!, lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1, maxHp = () => lvl('Hitpoints');
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;
    const nearest = (l: Pt[]) => [...l].sort((a, b) => Math.hypot(a.x - me().worldX, a.z - me().worldZ) - Math.hypot(b.x - me().worldX, b.z - me().worldZ))[0]!;
    const save = () => {
        p.coins = p.banked + h.count(COINS);
        p.levels = Object.fromEntries(['Thieving', 'Attack', 'Strength', 'Defence', 'Hitpoints', 'Mining', 'Woodcutting'].map(s => [s, lvl(s)]));
        if (Date.now() - (p.wealth.at(-1)?.[0] ?? 0) > 5 * 60_000) p.wealth.push([Date.now(), p.coins]);
        saveProgress(file(ME), p);
    };
    const here = () => side({ x: me().worldX, z: me().worldZ });
    let until = 0, seenDeath = 0;
    const going = () => Date.now() < until;
    // A death sends you to Lumbridge with most of your coins gone; the job carries on from there.
    const checkDeath = () => {
        const m = sdk.getState()!.gameMessages.filter(m => /you are dead/i.test(m.text)).at(-1);
        if (m && m.tick > seenDeath) { seenDeath = m.tick; p.deaths++; console.log(`died: ${h.count(COINS)} gp left on hand`); }
    };
    const alive = async () => { if (me().isDead) { await sdk.waitForCondition(s => !s.player!.isDead, 20_000); await sdk.waitForTicks(3); } checkDeath(); };
    async function go(t: Pt, label: string, d = 4) {
        await alive();
        // To or from Ardougne by ship: the wolves on White Wolf Mountain kill anyone this weak.
        const to = side(t);
        for (let at = here(); at !== to; at = here()) {
            const fare = at === 'karamja' || to === 'karamja' ? 30 : 60;
            if (h.count(COINS) < fare && at !== 'karamja') await bank();
            if (h.count(COINS) < fare) throw new Error('not enough coins for the ships');
            const dock = at === 'mainland' ? DOCKS.sarim : at === 'ardougne' ? DOCKS.ardougne : to === 'ardougne' ? DOCKS.brimhaven : DOCKS.musa;
            await legs(dock, 'the ship', 3); await sail(bot, sdk, dock); console.log(`sailed to ${h.pos()}`);
        }
        await legs(t, label, d);
    }
    async function legs(t: Pt, label: string, d: number) {
        const life = me().lifeId;
        for (let i = 0; i < 15 && !near(t, d); i++) {
            if (me().hp <= maxHp() / 2 && h.has(FOOD)) await bot.eatFood(FOOD);
            await h.walk(t, label, Math.max(1, d - 1)).catch(e => console.log(`walk ${label}: ${e}`));   // the toll gate sometimes needs a second go
            if (me().isDead || me().lifeId !== life) { await alive(); throw new Error(`died on the way to ${label}`); }
        }
        if (!near(t, d)) throw new Error(`could not reach ${label}`);
    }
    let rested = 0;
    // Eats, or rests at the bank when there's no food. Health comes back at about 1 a minute.
    async function heal(low: number) {
        if (me().hp > low) return false;
        if (h.has(FOOD)) { await bot.eatFood(FOOD); return true; }
        const t = Date.now();
        await bank();   // whoever it robbed may still be hitting it, and a death would cost the coins
        while (going() && me().hp < Math.min(maxHp(), low * 2)) await sdk.waitForTicks(15);
        rested += Date.now() - t;
        return true;
    }
    async function bank() {
        await go(me().worldX >= 3268 && me().worldZ < 3330 ? KHARID_BANK : nearest(BANKS), 'the bank');
        if (!(await bot.openBank()).success) throw new Error("the bank won't open");
        for (const id of new Set(sdk.getInventory().filter(i => !KEEP.test(i.name)).map(i => i.id))) await bot.depositItem(sdk.getInventory().find(i => i.id === id)!, -1);
        const spare = h.count(COINS) - (p.coins > 1000 ? 200 : 50);   // enough for the toll and food, then also the ships
        if (spare > 0) await bot.depositItem(COINS, spare);
        else if (spare < -30 && sdk.getBankItems().some(i => COINS.test(i.name))) await bot.withdrawItem(COINS, Math.min(-spare, sdk.getBankItems().find(i => COINS.test(i.name))!.count));
        await sdk.waitForTicks(2);
        p.banked = sdk.getBankItems().find(i => COINS.test(i.name))?.count ?? 0;
        await bot.closeBank(); save();
    }
    async function sell(store: Pt) {
        const goods = () => sdk.getInventory().filter(i => !KEEP.test(i.name));
        if (!goods().length) return;
        await go(store, 'the shop');
        if (!(await bot.openShop(/shop ?keeper|shop assistant/i)).success) throw new Error("the shop won't open");
        for (const name of new Set(goods().map(i => i.name))) await bot.sellToShop(new RegExp(`^${name.replace(/[^\w ]/g, '.')}$`, 'i'), 'all');
        await bot.closeShop();
    }

    // Each does one unit of work and says whether it worked.
    const work: Record<Job['kind'], (j: Job) => Promise<boolean>> = {
        async steal(j) {
            const n = sdk.findNearbyNpc(j.npc!, { reachable: true });
            if (!n) { if (!near(j.at, 5)) await go(j.at, 'the spot'); await sdk.waitForTicks(3); return false; }
            const r = await bot.pickpocketNpc(n);
            if (r.reason === 'stunned') await sdk.waitForTicks(8);   // clicks do nothing while stunned
            return r.success;
        },
        async fight(j) {
            const skill = (['Attack', 'Strength', 'Defence'] as const).toSorted((a, b) => lvl(a) - lvl(b))[0]!, cs = sdk.getState()!.combatStyle, style = cs?.styles.find(c => c.trainsSkills.includes(skill));
            if (style && cs!.currentStyle !== style.index) await sdk.sendSetCombatStyle(style.index);
            const n = sdk.findNearbyNpc(j.npc!, { reachable: true });
            if (!n) { if (!near(j.at, 5)) await go(j.at, 'the spot'); await sdk.waitForTicks(3); return false; }
            if (!(await bot.attack(n)).success) { await sdk.waitForTicks(2); return false; }
            let last = n as { x: number; z: number };
            for (let i = 0; i < 60; i++) {
                await sdk.waitForTicks(1);
                const s = sdk.getState()!.nearbyNpcs.find(x => x.index === n.index);
                if (!s || s.healthPercent === 0) break;
                last = s; if (me().hp <= maxHp() * 0.4) { await heal(Math.ceil(maxHp() * 0.4)); return false; }
            }
            await sdk.waitForTicks(4);
            for (const g of sdk.getState()!.groundItems.filter(g => LOOT.test(g.name) && Math.abs(g.x - last.x) <= 1 && Math.abs(g.z - last.z) <= 1).slice(0, 3)) if (h.freeSlots() > 0) await bot.pickupItem(g);
            if (h.freeSlots() === 0 && j.store) await sell(j.store);
            return true;
        },
        mine: gather, chop: gather,
        async food(j) {
            if (h.count(FOOD) >= 20 || h.freeSlots() < 2 || !h.has(COINS)) { until = 0; return false; }
            if (j.npc) {   // a shop, with one lot of stock to buy
                until = 0;
                const r = await bot.openShop(j.npc);
                if (!r.success) throw new Error(`the shop won't open: ${r.message}`);
                const got = await bot.buyFromShop(/^bread$/i, 10);
                await bot.closeShop();
                return got.success || h.has(FOOD);
            }
            if (!near(j.at, 8)) await go(j.at, 'the kebab shop');
            const before = h.count(FOOD);
            await h.talk(/kebab/i, [/^yes please/i]);
            return h.count(FOOD) > before;
        },
    };
    async function gather(j: Job) {
        if (h.freeSlots() === 0) { await sell(j.store!); await go(j.at, 'the spot'); }
        const spot = (await sdk.scanNearbyLocs(15)).filter(l => j.loc!.test(LOCS.get(l.id) ?? '') && l.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
        if (!spot) { if (!near(j.at, 5)) await go(j.at, 'the spot'); await sdk.waitForTicks(4); return false; }
        return (j.kind === 'mine' ? await bot.mineRock(spot) : await bot.chopTree(spot)).success;
    }

    async function choose(): Promise<Pick> {
        const can = allowed(lvl, h.count(COINS)), left = p.end - Date.now();
        const rivals = RACERS.filter(r => r !== ME && existsSync(file(r))).map(r => { const q = loadProgress<Partial<Race>>(file(r), {}); return `${q.model}: ${q.coins ?? 0} gp, doing "${q.turns?.at(-1)?.job ?? 'nothing yet'}"`; });
        const history = p.turns.slice(-6).map(t => `- ${t.job}: ${t.result ?? 'interrupted'}. You wrote: "${t.diary}"`);
        const system = `You control one character in an old-school fantasy game. Three AI models each started a brand-new character at the same moment. The one with the most coins when time runs out wins. Experience comes 25 times faster than normal, so levels rise quickly.
Pick your next job by its exact name from the list. A script then does it for up to ${JOB_MIN} minutes and you are asked again. Stealing fails less at higher Thieving, and whoever catches you may also attack you. Dying loses most coins you carry; banked coins are safe. With no food you must rest when hurt, at about 1 health a minute. More health (from fighting) means longer between rests. Shops pay a little less for each item of the same kind you sell them.
"reason": why, in one or two short plain sentences, for spectators. "diary": one short line to your future self about what you learned or plan.`;
        const prompt = `Time left: ${Math.round(left / 60_000)} minutes.\nYou: ${p.coins} gp, health ${me().hp}/${maxHp()}, ${h.count(FOOD)} pieces of food, died ${p.deaths} times.\nLevels: ${Object.entries(p.levels).map(([s, l]) => `${s} ${l}`).join(', ')}.\nRivals: ${rivals.join('; ') || 'not started'}.\nYour last jobs:\n${history.join('\n') || '- none yet'}\n\nJobs you can do now:\n${can.map(k => `- ${k}: ${MENU[k]!.about}`).join('\n')}\nLocked: ${Object.keys(MENU).filter(k => !can.includes(k)).map(k => `${k} (${MENU[k]!.level ? `${MENU[k]!.skill} ${MENU[k]!.level}` : 'needs coins'}; ${MENU[k]!.about})`).join('; ') || 'none'}`;
        for (let i = 0; i < 2; i++) {
            try { const c = clean(await askClaude(MODEL, system, prompt, SCHEMA), can); if (c) return c; console.log('the model picked something it cannot do'); }
            catch (e) { console.log(`no answer from ${MODEL}: ${e}`); }
        }
        const last = p.turns.at(-1)?.job;
        return { job: last && can.includes(last) ? last : 'fight chickens', reason: 'No answer from the model, so it carried on.', diary: '' };
    }

    await bot.skipTutorial();
    for (const i of sdk.getInventory().filter(i => /^(bronze (sword|dagger)|wooden shield)$/i.test(i.name))) await bot.equipItem(i);
    save();
    while (Date.now() < p.end) {
        until = 0;
        const t = Date.now(), pick = await choose(), j = MENU[pick.job]!, turn: Turn = { ...pick, at: t, coins: p.coins }, before = { ...p.levels }, deaths = p.deaths;
        p.turns.push(turn); save();
        console.log(`${MODEL} picks "${pick.job}": ${pick.reason}`);
        // The last ten minutes are kept for selling up.
        until = Math.min(Date.now() + JOB_MIN * 60_000, p.end - 60_000); rested = 0;
        let ok = 0, tries = 0, dry = 0, why = '';
        try {
            await go(j.at, pick.job);
            while (going()) {
                checkDeath();
                if (j.kind !== 'food' && await heal(Math.ceil(maxHp() * (j.kind === 'steal' ? 0.5 : 0.4)))) continue;
                if (!near(j.at, 25)) await go(j.at, pick.job);
                tries++;
                if (await work[j.kind](j)) { ok++; dry = 0; } else if (++dry >= 40) throw new Error('nothing worked 40 times in a row');
                if (tries % 20 === 0) { save(); console.log(`  ${ok}/${tries} | ${p.coins} gp | hp ${me().hp} | ${h.pos()}`); }
            }
        } catch (e) { why = `, then stopped: ${e instanceof Error ? e.message : e}`; }
        checkDeath();
        try { if (j.store) await sell(j.store); await bank(); } catch (e) { why += ` (could not sell or bank: ${e instanceof Error ? e.message : e})`; }
        save();
        const ups = Object.entries(p.levels).filter(([s, l]) => l > (before[s] ?? 1)).map(([s, l]) => `${s} ${before[s] ?? 1} to ${l}`);
        turn.result = `${p.coins >= turn.coins ? 'earned' : 'lost'} ${Math.abs(p.coins - turn.coins)} gp in ${Math.round((Date.now() - t) / 60_000)} min, ${ok} of ${tries} tries worked${rested > 60_000 ? `, ${Math.round(rested / 60_000)} min spent resting` : ''}${ups.length ? `, ${ups.join(', ')}` : ''}${p.deaths > deaths ? ', died' : ''}${why}`;
        save(); console.log(`done: ${turn.result}`);
        if (Date.now() - t < 60_000) await Bun.sleep(60_000);   // a job that fails at once must not burn through calls
    }
    p.wealth.push([Date.now(), p.coins]); saveProgress(file(ME), p);
    console.log(`race over: ${p.coins} gp`);
}, { timeout: (HOURS + 1) * 3_600_000 });
