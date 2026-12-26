import { runScript } from '../../sdk/runner';
import { helpers } from '../shared/lib';
import { loadProgress, saveProgress } from '../shared/progress';
import { join } from 'path';

// Lost City (quest_zanaris). Steps run in order from STEP (default start):
//   start  - Lumbridge swamp warrior (3145, 3202): "camped here" > "what makes you think" > "if it's hidden" > "don't know either"
//   knife  - ground knife in Lumbridge (3224, 3202)
//   shamus - chop the leprechaun tree (3138, 3212) with an axe; Shamus appears: "How does it fit in a shed then?"
//   bank   - Draynor: bank every weapon/armour/axe (Entrana monks search you), keep knife + lobsters + coins
//   boat   - Port Sarim monk (3045, 3236) "Yes, okay, I'm ready to go."; cross the gangplank on Entrana
//   dungeon- ladder (2820, 3374) with the cave monk: "Well that is a risk I will have to take." (prayer drained)
//   axe    - kill Entrana zombies (2842..2849, 9756..9766) unarmed until one drops a bronze axe (50/128)
//   spirit - chop the dramen tree (2860, 9734): the Tree spirit (att 90 str 95 def 80, 85 HP, crush) attacks; kill it
//   branch - chop BRANCHES branches, knife on one -> Dramen staff
//   exit   - magic door (2874, 9750) -> Wilderness (3250, 3772)
//   home   - walk to Edgeville bank, get coins
//   zanaris- wield the Dramen staff, open the Lumbridge swamp shed door (3202, 3169): quest complete + Zanaris
//   diamond- Draynor bank: uncut diamond, Dramen staff, coins; chisel from Lumbridge general store; cut it
//   jakut  - Door man at the east market door (3238, 9558) takes the cut diamond; Jakut (3252, 9572) "Yes please." -> buy dragon longsword, wield it
const ORDER = ['start', 'knife', 'shamus', 'bank', 'boat', 'dungeon', 'axe', 'spirit', 'branch', 'exit', 'home', 'diamond', 'zanaris', 'jakut', 'leave'];
// Resumes from lost_city_progress.json (the last finished step) unless STEP is given.
const PROGRESS = join(import.meta.dir, '..', process.env.BOT_USERNAME!, 'lost_city_progress.json');
const saved = loadProgress<{ done?: string }>(PROGRESS, {});
const FROM = process.env.STEP ?? (saved.done ? ORDER[ORDER.indexOf(saved.done) + 1] ?? 'finished' : 'start');
const ONLY = !!process.env.ONLY;
const FOOD = Number(process.env.FOOD ?? 20);
const BRANCHES = Number(process.env.BRANCHES ?? 3);
const EAT_AT = 50;
const FOOD_RE = /^(lobster|shark)$/i;
const ARMOUR = [/^rune full helm$/i, /^rune (platebody|chainbody)$/i, /^rune platelegs$/i, /^dragonfire shield$/i];

const WARRIOR = { x: 3145, z: 3203 };
const KNIFE = { x: 3224, z: 3202 };
const LEP_TREE = { x: 3138, z: 3212 };
const DRAYNOR = { x: 3092, z: 3245 };
const EDGE = { x: 3094, z: 3491 };
const SHIPMONK = { x: 3046, z: 3236 };
const ENTRANA_LADDER = { x: 2821, z: 3374 };
const ZOMBIES = { x: 2845, z: 9761 };
const DRAMEN = { x: 2860, z: 9736 };
const MAGIC_DOOR = { x: 2874, z: 9751 };
const SHED = { x: 3202, z: 3169 };
const JAKUT = { x: 3252, z: 9572 };
const MARKET_DOOR = { x: 3238, z: 9558 };   // east door; free from the east side
const LUMBRIDGE_STORE = { x: 3210, z: 3244 };   // sells chisels
// Entrana's monks refuse any weapon, armour (incl. hands/cape/shield), axe or pickaxe; necks/rings are fine.
const ALLOWED_WORN = /(amulet|necklace|ring)$/i;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk);
    const me = () => sdk.getState()!.player;
    const coins = () => h.count(/^coins$/i);
    async function far(t: { x: number; z: number }, label: string, tol = 2) {
        for (let i = 0; i < 12 && !(await h.walk(t, label, tol)) && !(t.z > 9000 && me().worldZ < 9000); i++);
    }
    async function eat() {
        if (me().hp < EAT_AT && h.has(FOOD_RE)) await bot.eatFood(FOOD_RE);
    }
    async function fight(re: RegExp, label: string) {
        const npc = sdk.getNearbyNpcs().filter(n => re.test(n.name) && n.reachable !== false && (!n.inCombat || n.targetIndex !== undefined))
            .sort((a, b) => a.distance - b.distance)[0];
        if (!npc) return false;
        const r = await bot.attack(npc);
        if (!r.success) { console.log(`${label} attack: ${r.message}`); await sdk.waitForTicks(2); return false; }
        await sdk.waitForCondition(s => {
            if (s.player.hp < EAT_AT || s.player.isDead) return true;
            const c = s.nearbyNpcs.find(n => n.index === npc.index);
            return !c || c.hp === 0;
        }, 120_000).catch(() => {});
        await eat();
        return true;
    }

    const steps: Record<string, () => Promise<void>> = {
        async start() {
            await far(WARRIOR, 'swamp warrior');
            await h.talk(/^warrior$/i, [/camped here/i, /what makes you think/i, /if it's hidden/i, /don't know either/i]);
        },

        async knife() {
            if (h.has(/^knife$/i)) return;
            await far(KNIFE, 'knife', 1);
            const k = sdk.findGroundItem(/^knife$/i);
            if (!k) { await h.scan('no knife on the ground'); return; }
            console.log('knife:', (await bot.pickupItem(k)).success);
            if (!h.has(/^knife$/i)) throw new Error('no knife');
        },

        async shamus() {
            if (!h.has(/axe$/i)) throw new Error('need an axe in the inventory for the leprechaun tree');
            await far(LEP_TREE, 'leprechaun tree', 2);
            for (let i = 0; i < 4 && !sdk.findNearbyNpc(/shamus|leprechaun/i); i++) {
                const tree = (await sdk.scanNearbyLocs(4)).find(l => l.x === 3138 && l.z === 3212);
                console.log('tree:', tree?.name, tree?.optionsWithIndex.map(o => o.text).join('/'));
                if (!tree) break;
                await bot.interactLoc(tree, 1);
                await sdk.waitForCondition(s => s.nearbyNpcs.some(n => /shamus|leprechaun/i.test(n.name)) || s.dialog.isOpen, 8_000).catch(() => {});
                if (sdk.getState()!.dialog.isOpen) await h.chat();
            }
            await h.talk(/shamus|leprechaun/i, [/how does it fit/i]);
        },

        async bank() {
            await far(DRAYNOR, 'draynor bank');
            for (const e of sdk.getEquipment()) if (!ALLOWED_WORN.test(e.name)) await bot.unequipItem(e.name);
            const o = await bot.openBank();
            if (!o.success) throw new Error(`bank: ${o.message}`);
            for (const n of [...new Set(sdk.getInventory().map(i => i.name))]) {
                if (/^(knife|lobster|shark|coins)$/i.test(n)) continue;
                await bot.depositItem(new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), -1);
            }
            const need = FOOD - h.count(FOOD_RE);
            if (need > 0) await bot.withdrawItem(FOOD_RE, need);
            if (coins() < 200) await bot.withdrawItem(/^coins$/i, 200 - coins()).catch(() => {});
            await bot.closeBank();
            console.log('inv:', sdk.getInventory().map(i => `${i.name} x${i.count}`).join(', '), '| worn:', sdk.getEquipment().map(e => e.name).join(', '));
        },

        async boat() {
            if (me().worldX < 2900) return;   // already on Entrana
            await far(SHIPMONK, 'entrana monks');
            await h.talk(/^monk of entrana$/i, [/ready to go/i]);
            await sdk.waitForCondition(s => s.player.worldX < 2900, 30_000).catch(() => {});
            await sdk.waitForTicks(3);
            console.log('after sail:', h.pos());
            if (me().worldX >= 2900) { console.log('messages:', h.messages().slice(-4)); throw new Error('not on Entrana'); }
            if (me().level > 0) {
                const plank = (await sdk.scanNearbyLocs(8)).find(l => /gangplank/i.test(l.name) && l.optionsWithIndex.length);
                if (plank) await bot.interactLoc(plank, 1);
                await sdk.waitForCondition(s => s.player.level === 0, 8_000).catch(() => {});
            }
            console.log('on Entrana:', h.pos());
        },

        async dungeon() {
            if (me().worldZ > 9000) return;
            await far(ENTRANA_LADDER, 'entrana ladder', 1);
            const ladder = (await sdk.scanNearbyLocs(5)).find(l => /ladder/i.test(l.name) && l.x === 2820);
            if (!ladder) { await h.scan('no ladder'); throw new Error('ladder'); }
            await bot.interactLoc(ladder, 1);
            await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {});
            await h.chat([/risk i will have to take/i]);
            await sdk.waitForCondition(s => s.player.worldZ > 9000, 8_000).catch(() => {});
            console.log('dungeon:', h.pos(), '| prayer', sdk.getSkill('Prayer')?.level);
        },

        async axe() {
            if (h.has(/axe$/i)) return;
            await far(ZOMBIES, 'zombies', 3);
            for (let kills = 0; kills < 40 && !h.has(/axe$/i); ) {
                const ax = sdk.findGroundItem(/axe$/i);
                if (ax) { await bot.pickupItem(ax); continue; }
                if (await fight(/^zombie$/i, 'zombie')) {
                    kills++;
                    await sdk.waitForTicks(2);
                    const drop = sdk.findGroundItem(/axe$/i);
                    console.log(`zombie ${kills}: hp ${me().hp}, drop ${sdk.getState()!.groundItems.filter(g => g.distance < 3).map(g => g.name).join(', ')}`);
                    if (drop) await bot.pickupItem(drop);
                } else await sdk.waitForTicks(4);
            }
            console.log('axe:', sdk.getInventory().find(i => /axe$/i.test(i.name))?.name);
            if (!h.has(/axe$/i)) throw new Error('no axe from zombies');
            if (h.has(/axe$/i)) await bot.equipItem(/axe$/i);   // a weapon for the spirit, chops from the hand too
        },

        async spirit() {
            await far(DRAMEN, 'dramen tree', 2);
            for (let i = 0; i < 10; i++) {
                if (sdk.getState()!.gameMessages.slice(-5).some(m => /tree spirit defeated|you can now chop/i.test(m.text))) break;
                const spirit = sdk.findNearbyNpc(/tree spirit/i);
                if (spirit) { await fight(/tree spirit/i, 'tree spirit'); continue; }
                if (sdk.getState()!.dialog.isOpen) { await h.chat(); break; }
                const tree = (await sdk.scanNearbyLocs(6)).find(l => /dramen/i.test(l.name) || (l.x === 2860 && l.z === 9734));
                if (!tree) { await h.scan('no dramen tree'); return; }
                const branches = h.count(/dramen branch/i);
                await bot.interactLoc(tree, 1);
                await sdk.waitForCondition(s => s.nearbyNpcs.some(n => /tree spirit/i.test(n.name)) || s.dialog.isOpen, 8_000).catch(() => {});
                if (h.count(/dramen branch/i) > branches) { console.log('already past the spirit'); break; }
                if (sdk.getState()!.dialog.isOpen) await h.chat();
            }
            console.log('spirit step done: hp', me().hp, '| messages', h.messages().slice(-3));
        },

        async branch() {
            await far(DRAMEN, 'dramen tree', 2);
            for (let i = 0; i < BRANCHES * 3 && h.count(/dramen branch/i) + h.count(/dramen staff/i) < BRANCHES && h.freeSlots() > 0; i++) {
                const tree = (await sdk.scanNearbyLocs(6)).find(l => /dramen/i.test(l.name) || (l.x === 2860 && l.z === 9734));
                if (!tree) { await h.scan('no dramen tree'); return; }
                await bot.interactLoc(tree, 1);
                await sdk.waitForTicks(4);
                if (sdk.findNearbyNpc(/tree spirit/i)) await fight(/tree spirit/i, 'tree spirit');
            }
            console.log('branches:', h.count(/dramen branch/i));
            if (!h.has(/dramen staff/i)) {
                const knife = sdk.findInventoryItem(/^knife$/i), br = sdk.findInventoryItem(/dramen branch/i);
                if (!knife || !br) throw new Error('need knife + branch');
                await sdk.sendUseItemOnItem(knife.slot, br.slot);
                await sdk.waitForCondition(() => h.has(/dramen staff/i), 5_000).catch(() => {});
            }
            console.log('staff:', h.has(/dramen staff/i), '| messages', h.messages().slice(-2));
            if (!h.has(/dramen staff/i)) throw new Error('no dramen staff');
        },

        async exit() {
            if (me().worldZ < 9000) return;
            await far(MAGIC_DOOR, 'magic door', 1);
            if (me().worldZ < 9000) { console.log('out:', h.pos()); return; }   // the walk can open the door itself
            const door = (await sdk.scanNearbyLocs(5)).find(l => l.x === 2874 && l.z === 9750);
            if (!door) { await h.scan('no magic door'); throw new Error('magic door'); }
            await bot.interactLoc(door, 1);
            await sdk.waitForCondition(s => s.player.worldZ < 9000, 8_000).catch(() => {});
            console.log('out:', h.pos());
        },

        async home() {
            // Wilderness (3250, 3772) -> Edgeville, eating on the way.
            for (const pt of [{ x: 3240, z: 3700 }, { x: 3200, z: 3620 }, { x: 3130, z: 3540 }, EDGE]) { await eat(); await far(pt, `home ${pt.x},${pt.z}`, 3); }
            await bot.openBank();
            if (coins() < 120_000) await bot.withdrawItem(/^coins$/i, -1);
            for (const g of ARMOUR) await bot.withdrawItem(g, 1).catch(() => {});
            const need = 10 - h.count(FOOD_RE);
            if (need > 0) await bot.withdrawItem(FOOD_RE, need).catch(() => {});
            await bot.closeBank();
            for (const g of ARMOUR) if (h.has(g)) await bot.equipItem(g);
            console.log('coins:', coins());
        },

        async diamond() {
            if (h.has(/^diamond$/i)) return;
            await far(DRAYNOR, 'draynor bank', 3);
            if (!(await bot.openBank()).success) throw new Error('bank');
            const pick = (re: RegExp) => sdk.getBankItems().find(i => re.test(i.name));
            const gem = pick(/^(uncut )?diamond$/i);
            if (!gem && !h.has(/^(uncut )?diamond$/i)) throw new Error('no diamond in the bank');
            if (h.freeSlots() < 4) for (const it of [...sdk.getInventory()]) if (!/^(coins|lobster|shark)$/i.test(it.name)) await bot.depositItem(it, -1);
            if (gem) await bot.withdrawItem(gem, 1);
            for (const re of [/^chisel$/i, /^dramen staff$/i]) { const it = pick(re); if (it && !h.has(re)) await bot.withdrawItem(it, 1); }
            if (coins() < 150_000 && pick(/^coins$/i)) await bot.withdrawItem(pick(/^coins$/i)!, -1);
            await bot.closeBank();
            if (!h.has(/dramen staff/i) && !sdk.getEquipment().some(e => /dramen staff/i.test(e.name))) throw new Error('no Dramen staff');
            if (!h.has(/^chisel$/i)) {
                await far(LUMBRIDGE_STORE, 'lumbridge general store', 3);
                await bot.openShop(/shop ?keeper|assistant/i);
                console.log('chisel:', (await bot.buyFromShop(/^chisel$/i, 1)).success);
                await bot.closeShop();
            }
            if (h.has(/^uncut diamond$/i)) {
                const c = sdk.findInventoryItem(/^chisel$/i), d = sdk.findInventoryItem(/^uncut diamond$/i);
                if (!c || !d) throw new Error('chisel or diamond missing');
                await sdk.sendUseItemOnItem(c.slot, d.slot);
                await sdk.waitForCondition(s => s.dialog.isOpen || s.inventory.some(i => /^diamond$/i.test(i.name)), 6_000).catch(() => {});
                if (sdk.getState()!.dialog.isOpen) await h.chat([/diamond/i]);
                await sdk.waitForCondition(s => s.inventory.some(i => /^diamond$/i.test(i.name)), 6_000).catch(() => {});
            }
            console.log('diamond:', h.has(/^diamond$/i), '| coins', coins(), '| messages', h.messages().slice(-2));
            if (!h.has(/^diamond$/i)) throw new Error('diamond not cut');
        },

        async zanaris() {
            if (me().worldZ > 9000) return;
            if (!h.has(/^diamond$/i)) await steps.diamond();
            if (!sdk.getEquipment().some(e => /dramen staff/i.test(e.name))) console.log('wield staff:', (await bot.equipItem(/dramen staff/i)).success);
            await far(SHED, 'swamp shed', 2);
            for (let i = 0; i < 4 && me().worldZ < 9000; i++) {
                const door = (await sdk.scanNearbyLocs(4)).filter(l => /door/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
                if (!door) { await h.scan('no shed door'); return; }
                console.log('door', door.name, door.x, door.z, door.optionsWithIndex.map(o => o.text).join('/'));
                await bot.interactLoc(door, 1);
                await sdk.waitForCondition(s => s.player.worldZ > 9000, 6_000).catch(() => {});
            }
            await sdk.waitForTicks(3);
            console.log('zanaris:', h.pos(), '| messages', h.messages().slice(-3));
            if (me().worldZ < 9000) throw new Error('not in Zanaris');
        },

        async jakut() {
            // The market door men want one cut diamond each way in; the east door is free from the inside.
            if (me().worldX < MARKET_DOOR.x) {
                await far({ x: MARKET_DOOR.x - 1, z: MARKET_DOOR.z }, 'market door', 1);
                const door = (await sdk.scanNearbyLocs(4)).filter(l => /door/i.test(l.name)).sort((a, b) => Math.hypot(a.x - MARKET_DOOR.x, a.z - MARKET_DOOR.z) - Math.hypot(b.x - MARKET_DOOR.x, b.z - MARKET_DOOR.z))[0];
                if (!door) { await h.scan('no market door'); throw new Error('market door'); }
                console.log('market door', door.name, door.x, door.z);
                await bot.interactLoc(door, 1);
                await sdk.waitForCondition(s => s.dialog.isOpen, 8_000).catch(() => {});
                await h.chat([/^okay/i]);
                await sdk.waitForTicks(3);
                if (me().worldX < MARKET_DOOR.x) { await bot.walkTo(MARKET_DOOR.x + 1, MARKET_DOOR.z, 0); }
                console.log('past the door man:', me().worldX >= MARKET_DOOR.x, h.pos(), '| diamond', h.has(/^diamond$/i), h.messages().slice(-2));
                if (me().worldX < MARKET_DOOR.x) throw new Error('door man');
            }
            await far(JAKUT, 'jakut', 2);
            await bot.interactNpc(/^jakut$/i, /trade/i).catch(() => {});
            await sdk.waitForCondition(s => s.dialog.isOpen || s.shop.isOpen, 6_000).catch(() => {});
            if (!sdk.getState()!.shop.isOpen) {
                if (!sdk.getState()!.dialog.isOpen) await bot.talkTo(/^jakut$/i);
                await h.chat([/yes please/i]);
                await sdk.waitForCondition(s => s.shop.isOpen, 6_000).catch(() => {});
            }
            if (!sdk.getState()!.shop.isOpen) { await h.scan('jakut'); return; }
            const it = sdk.getState()!.shop.shopItems.find(i => /^dragon longsword$/i.test(i.name));
            console.log(`dragon longsword: ${it?.buyPrice}gp x${it?.count} | coins ${coins()}`);
            const r = await bot.buyFromShop(/^dragon longsword$/i, 1);
            await bot.closeShop();
            console.log('bought:', r.success, r.message ?? '', '| coins', coins());
            if (h.has(/^dragon longsword$/i)) console.log('wield:', (await bot.equipItem(/^dragon longsword$/i)).success);
            const cs = sdk.getState()?.combatStyle;
            console.log('styles:', cs?.styles.map(s => `${s.index}:${s.name}`).join(', '));
        },

        async leave() {
            // Zanaris ladder out -> Lumbridge swamp (3260, 3171), then Edgeville bank.
            if (me().worldZ > 9000) {
                if (me().worldX >= MARKET_DOOR.x) await h.walk({ x: MARKET_DOOR.x + 1, z: MARKET_DOOR.z }, 'market door', 1);   // may go through it by itself
                const door = (await sdk.scanNearbyLocs(4)).filter(l => /door/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
                if (door && me().worldX >= MARKET_DOOR.x) { await bot.interactLoc(door, 1); await sdk.waitForTicks(3); }
                for (let i = 0; i < 6 && me().worldZ > 9000; i++) {
                    const ladder = (await sdk.scanNearbyLocs(40)).filter(l => /ladder/i.test(l.name)).sort((a, b) => a.distance - b.distance)[0];
                    if (!ladder) { await h.scan('no zanaris ladder', 30); throw new Error('ladder'); }
                    console.log('ladder', ladder.x, ladder.z);
                    await bot.interactLoc(ladder, 1);
                    await sdk.waitForCondition(s => s.player.worldZ < 9000, 15_000).catch(() => {});
                }
                if (me().worldZ > 9000) throw new Error('still in Zanaris');
            }
            await far(EDGE, 'edgeville bank', 3);
            console.log('home:', h.pos(), '| worn', sdk.getEquipment().map(e => e.name).join(', '));
        },
    };

    if (FROM === 'finished') { console.log('end: already finished'); return; }
    const start = ORDER.indexOf(FROM);
    if (start < 0) throw new Error(`unknown STEP ${FROM}`);
    for (const s of ONLY ? [FROM] : ORDER.slice(start)) {
        console.log(`== ${s} == ${h.pos()} hp ${me().hp}`);
        await steps[s]();
        if (s === 'jakut' && !sdk.getEquipment().some(e => /^dragon longsword$/i.test(e.name))) throw new Error('dragon longsword not wielded');
        saveProgress(PROGRESS, { done: s, at: new Date().toISOString() });
    }
    console.log('end:', h.pos(), '| worn', sdk.getEquipment().map(e => e.name).join(', '));
}, { timeout: 120 * 60_000 });
