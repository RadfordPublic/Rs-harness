import { runScript } from '../../../sdk/runner';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import { helpers } from './lib';

// Kills the chaos druids in Edgeville Dungeon for herbs (drop tables/chaos_druid.rs2), training
// the lowest of Att/Str/Def. Loots herbs, vials of water, snape grass, limpwurt, runes, coins, gems;
// buries the bones. Banks at Edgeville when full or out of food, identifies herbs at the bank, and
// takes FOOD_N food back down. Progress in herb_progress.json.
//   MAX_MINUTES=30 bun --env-file=bots/test1/bot.env bots/test1/herb/druid_herbs.ts
//   STEP=bank   only a bank trip (identify + deposit)
const MAX_MINUTES = Number(process.env.MAX_MINUTES ?? 30);
const FOOD_N = Number(process.env.FOOD_N ?? 8);
const STEP = process.env.STEP ?? 'loop';
const PROGRESS = join(import.meta.dir, 'herb_progress.json');

const BANK = { x: 3094, z: 3491 };           // Edgeville
const TRAPDOOR = { x: 3097, z: 3468 };
const LADDER_BOTTOM = { x: 3096, z: 9867 };
const DRUIDS = { x: 3109, z: 9936 };
const SKILLS = ['Attack', 'Strength', 'Defence'] as const;
const LOOT = /^(herb|vial of water|snape grass|limpwurt root|law rune|nature rune|coins|uncut .*|eye of newt|.*talisman)$/i;
const FOOD = /^(shrimps|anchovies|cooked meat|cooked chicken|trout|salmon|lobster|bread|tuna)$/i;
const inDruids = (x: number, z: number) => x >= 3095 && x <= 3125 && z >= 9915 && z <= 9955;

type Progress = { kills: number; looted: Record<string, number>; banked: Record<string, number>; trips: number };

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    // A full C: drive once left herb_progress.json empty and every run died on JSON.parse for weeks.
    // Read leniently (keep the bad file aside) and save via tmp + rename so a failed write can't truncate it.
    const p: Progress = { kills: 0, looted: {}, banked: {}, trips: 0 };
    if (existsSync(PROGRESS)) {
        try { Object.assign(p, JSON.parse(readFileSync(PROGRESS, 'utf-8'))); }
        catch (e) { console.log(`progress file unreadable (${e}); starting fresh`); try { renameSync(PROGRESS, `${PROGRESS}.bad`); } catch {} }
    }
    const save = () => {
        try { writeFileSync(`${PROGRESS}.tmp`, JSON.stringify(p, null, 2) + '\n'); renameSync(`${PROGRESS}.tmp`, PROGRESS); }
        catch (e) { console.log(`progress save failed: ${e}`); }
    };
    const lvl = (s: string) => sdk.getSkill(s)?.baseLevel ?? 1;
    const xp = (s: string) => sdk.getSkill(s)?.experience ?? 0;
    const me = () => sdk.getState()!.player;
    const hp = () => me().hp;
    const underground = () => me().worldZ > 9000;
    const deadline = Date.now() + MAX_MINUTES * 60_000;
    const report = () => `kills ${p.kills} | ${SKILLS.map(s => `${s[0]}${lvl(s)}`).join(' ')} HP ${hp()}/${lvl('Hitpoints')} Pray ${lvl('Prayer')} Herb ${lvl('Herblore')}`
        + ` | food ${h.count(FOOD)} free ${h.freeSlots()} | looted ${JSON.stringify(p.looted)}`;

    async function walkRetry(t: { x: number; z: number }, label: string, tol = 3) {
        for (let i = 0; i < 4; i++) if (await h.walk(t, label, tol)) return true;
        return false;
    }

    async function goDown() {
        if (underground()) return;
        await walkRetry(TRAPDOOR, 'trapdoor', 2);
        for (let i = 0; i < 4 && !underground(); i++) {
            const trap = (await sdk.scanNearbyLocs(6)).find(l => /trapdoor/i.test(l.name));
            if (!trap) { await h.scan('no trapdoor', 8); return; }
            const opt = trap.optionsWithIndex.find(o => /climb/i.test(o.text)) ?? trap.optionsWithIndex.find(o => /open/i.test(o.text));
            console.log(`trapdoor options: ${trap.optionsWithIndex.map(o => o.text).join('|')}`);
            await bot.interactLoc(trap, opt ? new RegExp(`^${opt.text}$`, 'i') : 1);
            await sdk.waitForCondition(() => underground(), 5_000).catch(() => {});
            await sdk.waitForTicks(2);
        }
        console.log('down:', h.pos());
    }

    async function goUp() {
        if (!underground()) return;
        await walkRetry(LADDER_BOTTOM, 'ladder', 2);
        await h.climb('up', /ladder/i);
    }

    async function buryBones() {
        for (const b of sdk.getInventory().filter(i => /^bones$/i.test(i.name))) {
            const opt = b.optionsWithIndex.find(o => /bury/i.test(o.text));
            if (!opt) continue;
            const before = xp('Prayer');
            await sdk.sendUseItem(b.slot, opt.opIndex);
            await sdk.waitForCondition(() => xp('Prayer') > before, 3_000).catch(() => {});
        }
    }

    async function identifyHerbs() {
        // Each unidentified herb is tried once (by slot); ones above our level just stay "Herb".
        const slots = sdk.getInventory().filter(it => /^herb$/i.test(it.name)).map(it => it.slot);
        let done = 0;
        for (const slot of slots) {
            const herb = sdk.getInventory().find(it => it.slot === slot && /^herb$/i.test(it.name));
            const opt = herb?.optionsWithIndex.find(o => /identify/i.test(o.text));
            if (!herb || !opt) continue;
            await sdk.sendUseItem(slot, opt.opIndex);
            const ok = await sdk.waitForCondition(() => !sdk.getInventory().some(it => it.slot === slot && /^herb$/i.test(it.name)), 2_400).then(() => true, () => false);
            if (ok) done++;
        }
        if (slots.length) console.log(`identified ${done}/${slots.length} herbs`);
    }

    async function bankTrip() {
        console.log('bank trip:', report());
        await goUp();
        await walkRetry(BANK, 'edgeville bank', 3);
        await identifyHerbs();
        const o = await bot.openBank();
        if (!o.success) { console.log('open bank failed:', o.message); return false; }
        for (const n of [...new Set(sdk.getInventory().filter(i => !FOOD.test(i.name) && !/^(rune longsword|rune kiteshield)$/i.test(i.name)).map(i => i.name))]) {
            const c = h.count(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
            const r = await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
            if (r.success) p.banked[n] = (p.banked[n] ?? 0) + c;
        }
        await sdk.waitForTicks(1);
        // Top up food from the bank.
        const want = FOOD_N - h.count(FOOD);
        const bf = sdk.getState()!.bank.items.find(i => FOOD.test(i.name));
        if (want > 0 && bf) await bot.withdrawItem(bf.slot, Math.min(want, bf.count));
        const bank = sdk.getState()!.bank.items;
        console.log('BANK:', bank.filter(i => /herb|ranarr|guam|marrentill|tarromin|harralander|irit|avantoe|kwuarm|cadantine|lantadyme|dwarf|vial|snape|limpwurt|newt|potion|coins|rune/i.test(i.name)).map(i => `${i.name} x${i.count}`).join(', '));
        await bot.closeBank();
        p.trips++; save();
        return true;
    }

    async function pickStyle() {
        const skill = [...SKILLS].sort((a, b) => lvl(a) - lvl(b))[0];
        const cs = sdk.getState()?.combatStyle;
        const style = cs?.styles.find(c => c.trainsSkills.includes(skill));
        if (style && cs?.currentStyle !== style.index) { await sdk.sendSetCombatStyle(style.index); await sdk.waitForTicks(1); }
    }

    async function lootNear() {
        for (let i = 0; i < 8; i++) {
            const g = sdk.getState()!.groundItems.filter(g => (LOOT.test(g.name) || /^bones$/i.test(g.name)) && g.distance <= 6)
                .sort((a, b) => a.distance - b.distance)[0];
            if (!g) return;
            const stackable = /rune|coins/i.test(g.name) && h.has(new RegExp(`^${g.name}$`, 'i'));
            if (h.freeSlots() === 0 && !stackable) return;
            const before = h.count(new RegExp(`^${g.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
            const r = await bot.pickupItem(g);
            if (!r.success) return;
            if (/^bones$/i.test(g.name)) { await buryBones(); continue; }
            const got = h.count(new RegExp(`^${g.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')) - before;
            if (got > 0) { p.looted[g.name] = (p.looted[g.name] ?? 0) + got; save(); }
        }
    }

    await bot.closeInterface();
    if (STEP === 'bank') { await bankTrip(); return; }
    for (const re of [/^rune longsword$/i, /^rune kiteshield$/i]) if (sdk.findInventoryItem(re)) await bot.equipItem(re);
    console.log('start:', report());

    let misses = 0;
    while (Date.now() < deadline && misses < 40) {
        if (me().isDead) { console.log('DIED'); await sdk.waitForCondition(s => !s.player.isDead, 30_000).catch(() => {}); break; }
        const lowHp = hp() <= Math.max(6, Math.floor(lvl('Hitpoints') * 0.4));
        if (lowHp && h.has(FOOD)) { await bot.eatFood(FOOD); continue; }
        if (h.freeSlots() < 2 || (lowHp && !h.has(FOOD))) {
            if (lowHp) console.log('low HP, no food');
            if (!(await bankTrip())) break;
            if (hp() <= Math.max(6, Math.floor(lvl('Hitpoints') * 0.4)) && !h.has(FOOD)) {
                console.log('no food in bank either; resting at the bank');
                await sdk.waitForCondition(() => hp() >= lvl('Hitpoints') - 2, 300_000).catch(() => {});
            }
            continue;
        }
        if (!underground()) { await goDown(); continue; }
        if (!inDruids(me().worldX, me().worldZ)) { if (!(await walkRetry(DRUIDS, 'druids', 4))) { await h.scan('path to druids', 12); misses += 5; } continue; }
        await lootNear();
        await pickStyle();
        const d = sdk.getNearbyNpcs().filter(n => /^chaos druid$/i.test(n.name) && n.hp !== 0 && n.reachable !== false && inDruids(n.x, n.z))
            .sort((a, b) => a.distance - b.distance)[0];
        if (!d) { misses++; await sdk.waitForTicks(3); continue; }
        if (!(await bot.attack(d)).success) { misses++; await sdk.waitForTicks(1); continue; }
        await sdk.waitForCondition(s => !s.nearbyNpcs.some(n => n.index === d.index && n.hp !== 0)
            || s.player.hp <= Math.max(6, Math.floor(lvl('Hitpoints') * 0.4)), 40_000).catch(() => {});
        if (!sdk.getNearbyNpcs().some(n => n.index === d.index && n.hp !== 0)) {
            p.kills++; misses = 0;
            await sdk.waitForTicks(2);
            await lootNear();
            save();
            if (p.kills % 10 === 0) console.log(report());
        }
    }
    save();
    console.log('done:', report());
}, { timeout: (MAX_MINUTES + 10) * 60_000 });
