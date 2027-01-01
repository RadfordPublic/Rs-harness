import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import { Spells } from '../../sdk/spells';
import { helpers, type Pt } from './lib';

// What a quest script needs over and over: read the journal, talk until something changes, click something until it does.
const JOURNAL_PAGE = 8134, SHARK = 385;
const GEAR = [1163, 1725, 1305, 1127, 1079];   // rune helm, amulet of strength, dragon longsword, rune body and legs
const TELEPORTS = {
    varrock: [Spells.VARROCK_TELEPORT, { x: 3212, z: 3424 }], lumbridge: [Spells.LUMBRIDGE_TELEPORT, { x: 3222, z: 3218 }],
    falador: [Spells.FALADOR_TELEPORT, { x: 2965, z: 3380 }], camelot: [Spells.CAMELOT_TELEPORT, { x: 2757, z: 3478 }],
    trollheim: [7455, { x: 2890, z: 3679 }],   // after Eadgar's Ruse
} as const;
/** The journal page as plain words: no colour tags, one line. */
export const plain = (text: string) => text.replace(/@\w{3}@/g, '').replace(/[|\s]+/g, ' ').trim();

/** An answer that counts once, for conversations that run in circles. */
export function once(re: RegExp): RegExp {
    let used = false;
    const o = new RegExp(re.source, re.flags); o.test = s => !used && re.test(s) && (used = true);
    return o;
}
export function questing(bot: BotActions, sdk: BotSDK) {
    const h = helpers(bot, sdk), me = () => sdk.getState()!.player!;
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;
    const slot = (id: number) => sdk.getInventory().find(i => i.id === id), held = (id: number) => !!slot(id);
    const last = () => h.messages().slice(-2).join(' ');
    const life = me().lifeId, dead = () => me().isDead || me().lifeId !== life;

    async function go(t: Pt, label: string, d = 2) {
        const end = Date.now() + 15 * 60_000;   // a locked door in the way would keep him trying for hours
        for (let i = 0; i < 12 && Date.now() < end && !near(t, d) && !dead(); i++) {
            await h.walk(t, label, Math.max(0, d - 1));
        }
        if (dead()) throw new Error(`DIED on the way to ${label}`);
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    async function journal(button: number): Promise<string> {
        type Page = { isOpen: boolean; interfaceId: number; debugInfo?: string[] };
        const page = () => sdk.getState()!.interface as Page;
        const read = () => page().isOpen && page().interfaceId === JOURNAL_PAGE ? plain((page().debugInfo ?? []).map(l => l.match(/text="(.*)"$/)?.[1] ?? '').join(' ')) : '';
        let text = '';   // being hit closes the page half read, so keep the longest look until one lasts a full tick
        for (let i = 0, whole = false; i < 10 && !whole; i++) {
            if (page().isOpen && page().interfaceId !== JOURNAL_PAGE) await bot.closeInterface();   // a bank left open by a crash hides the journal
            await sdk.sendClickComponent(button);
            await sdk.waitForCondition(() => !!read().trim(), 3_000).catch(() => {});
            const early = read(); await sdk.waitForTicks(1);
            const late = read(); whole = !!late.trim();
            for (const t of [early, late]) if (t.length > text.length) text = t;
        }
        await bot.closeInterface();
        return text;
    }
    /** Reads dialogue until `ok` or silence. People pause mid-conversation, and clicking again would cut them off. */
    async function listen(ok: () => boolean, answers: RegExp[] = []) {
        for (let wait = 6_000; await sdk.waitForCondition(s => ok() || s.dialog.isOpen, wait).then(() => !ok(), () => false); wait = 4_000) await h.chat(answers);
    }
    /** Clicks a loc (its `op`-th option, or uses `item` on it) until `ok`, reading any dialogue on the way. */
    async function use(id: number, what: string, ok: () => boolean, answers: RegExp[] = [], item?: number, op = 1) {
        for (let i = 0; i < 6 && !ok(); i++) {
            const l = (await sdk.scanNearbyLocs(12)).filter(l => l.id === id).sort((a, b) => Number(a.reachable === false) - Number(b.reachable === false) || a.distance - b.distance)[0];
            const it = item === undefined ? undefined : slot(item);
            if (item !== undefined && !it) throw new Error(`no item ${item} for ${what}`);
            if (l) await (it ? sdk.sendUseItemOnLoc(it.slot, l.x, l.z, id) : sdk.sendInteractLoc(l.x, l.z, id, op));
            await listen(ok, answers);
        }
        if (!ok()) { await h.scan(what); throw new Error(`stuck: ${what} at ${h.pos()}: ${last()}`); }
        await h.chat();
        await sdk.waitForTicks(1);
    }
    /** One conversation, start to end. Returns what was said. */
    async function talk(id: number, who: string, answers: RegExp[] = []) {
        await sdk.waitForCondition(() => sdk.getNearbyNpcs().some(n => n.id === id), 15_000).catch(() => {});
        for (let i = 0; i < 4; i++) {
            const n = sdk.getNearbyNpcs().filter(n => n.id === id).sort((a, b) => a.distance - b.distance)[0];
            if (!n) { await h.scan(`no ${who}`); throw new Error(`${who} is not there`); }
            await bot.talkTo(n);
            await sdk.waitForCondition(s => s.dialog.isOpen, 3_000).catch(() => {});
            const said = plain(await h.chat(answers));
            await sdk.waitForTicks(1);
            if (said) { console.log(`${who}: ${said.slice(-300)}`); return said; }
        }
        throw new Error(`${who} won't talk: ${last()}`);
    }
    /** Uses the item in this slot on someone, through the door first when it has shut between them. */
    async function useOn(itemSlot: number, n: { index: number; x: number; z: number; reachable?: boolean }) {
        if (n.reachable === false) await h.walk(n, 'the person behind the door', 0);
        await sdk.sendUseItemOnNpc(itemSlot, n.index);
    }
    /** Everything into the open bank, what he wears too. */
    async function strip() {
        for (let i = 0; i < 3 && (i === 0 || sdk.getEquipment().length); i++) {   // with a full pack, what he wears only comes off the second time round
            if (i) await bot.closeBank();
            for (const e of sdk.getEquipment()) await bot.unequipItem(e);
            const r = await bot.openBank();
            if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
            for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(slot(id)!, -1);
        }
        if (sdk.getInventory().length || sdk.getEquipment().length) throw new Error('could not bank everything');
    }
    async function take(id: number, n: number, must = true) {
        const it = sdk.getBankItems().find(i => i.id === id);
        if (it) await bot.withdrawItem(it, Math.min(n, it.count));
        const got = sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
        if (must && got < n) throw new Error(`only ${got} of ${n} of item ${id} in the bank`);
    }
    async function eat(below = 55) {
        while (me().hp < below && held(SHARK) && !dead()) await bot.eatFood(slot(SHARK)!);
        if (dead()) throw new Error(`DIED at ${h.pos()}`);
        if (me().hp < 25) throw new Error(`out of food with ${me().hp} hitpoints at ${h.pos()}`);
    }
    /** Banks the pack (not what he wears) and takes [id, amount] pairs, plus one of each `maybe` the bank has. */
    async function pack(bank: Pt, items: [number, number][], maybe: (number | [number, number])[] = []) {
        await go(bank, 'the bank', 3);
        const r = await bot.openBank();
        if (!r.success) throw new Error(`the bank won't open at ${h.pos()}: ${r.message}`);
        for (const id of new Set(sdk.getInventory().map(i => i.id))) await bot.depositItem(slot(id)!, -1);
        for (const [id, n] of items) await take(id, n);
        for (const m of maybe) { const [id, n] = typeof m === 'number' ? [m, 1] as const : m; await take(id, n, false); }
        await bot.closeBank();
        console.log(`packed: ${sdk.getInventory().map(i => i.name + (i.count > 1 ? ` x${i.count}` : '')).join(', ')}`);
    }
    /** Fills his prayer up at the chapel in Seers' Village. */
    async function pray() {
        const full = () => { const p = sdk.getSkill('Prayer')!; return p.level >= p.baseLevel; };
        if (!full()) { await go({ x: 2697, z: 3463 }, 'the chapel', 1); await use(409, 'the altar', full); }
    }
    /** Fighting gear on, out of the pack or else the bank he stands at. */
    async function dress(ids = GEAR) {
        const off = () => ids.filter(id => !sdk.getEquipment().some(e => e.id === id));
        if (!off().length) return;
        if (off().some(id => !held(id)) && !(await bot.openBank()).success) throw new Error(`the bank won't open at ${h.pos()}`);
        const PLATE = 1127, CHAIN = 1113;   // a rune platebody only goes on after Dragon Slayer
        if (off().includes(PLATE) && !sdk.getBankItems().some(i => i.id === PLATE) && !held(PLATE)) ids = ids.map(id => id === PLATE ? CHAIN : id);
        const RUNE_HELM = 1163, ADAMANT_HELM = 1161;
        if (off().includes(RUNE_HELM) && !sdk.getBankItems().some(i => i.id === RUNE_HELM) && !held(RUNE_HELM)) ids = ids.map(id => id === RUNE_HELM ? ADAMANT_HELM : id);
        for (const id of off()) if (!held(id)) await take(id, 1);
        await bot.closeBank();   // nothing can be put on while it is open
        for (const id of off()) await bot.equipItem(slot(id)!);
        if (off().length) throw new Error(`could not put on ${off()}`);
    }
    /** Buys until he has `n`. */
    async function buy(id: number, n: number, t: Pt, keeper: RegExp, item: RegExp) {
        const got = () => sdk.getInventory().filter(i => i.id === id).reduce((a, i) => a + i.count, 0);
        if (got() >= n) return;
        await go(t, `${keeper}'s shop`, 3);
        let shop = await bot.openShop(keeper);
        for (let i = 0; i < 2 && !shop.success; i++) { await bot.closeInterface(); await sdk.waitForTicks(4); shop = await bot.openShop(keeper); }   // he wanders, and someone may be talking to him
        if (!shop.success) throw new Error(`${keeper}'s shop won't open: ${shop.message}`);
        await bot.buyFromShop(item, n - got()); await bot.closeShop();
        if (got() < n) throw new Error(`only ${got()} of ${n} ${item} bought: ${last()}`);
    }
    async function tele(spell: keyof typeof TELEPORTS) {
        const [button, t] = TELEPORTS[spell];
        for (let i = 0; i < 6 && !near(t, 15); i++) { await sdk.sendClickComponent(button); await sdk.waitForCondition(() => near(t, 15), 5_000).catch(() => {}); }
        if (!near(t, 15)) { console.log(`the ${spell} teleport failed, walking: ${last()}`); await go(t, spell, 15); }   // out of runes, mostly
        await sdk.waitForTicks(2);
        console.log(`teleported to ${spell} ${h.pos()}`);
    }
    async function pickUp(id: number, t: Pt, what: string, d = 2) {
        for (let i = 0; i < 12 && !held(id); i++) {
            await go(t, what, d);
            const g = sdk.getGroundItems().filter(g => g.id === id).sort((a, b) => a.distance - b.distance)[0];
            if (g) await bot.pickupItem(g); else await sdk.waitForTicks(8);
        }
        if (!held(id)) throw new Error(`no ${what} at ${h.pos()}`);
    }
    /** Fights one kind of npc, eating on the way, until `won`. */
    async function fight(id: number, what: string, won: () => boolean) {
        for (let i = 0; i < 60 && !won(); i++) {
            await eat();
            const n = sdk.getNearbyNpcs().filter(n => n.id === id && n.hp !== 0).sort((a, b) => Number(a.reachable === false) - Number(b.reachable === false) || a.distance - b.distance)[0];
            if (n && !me().combat?.inCombat) await bot.attack(n);
            await sdk.waitForCondition(() => won() || me().hp < 55, 3_000).catch(() => {});
        }
        if (!won()) throw new Error(`could not beat ${what}: ${last()}`);
        console.log(`beat ${what}, hp ${me().hp}`);
    }
    /** Item on item until `made` is in the pack. */
    async function mix(a: number, b: number, made: number) {
        for (let i = 0; i < 4 && !held(made); i++) {
            if (!held(a) || !held(b)) throw new Error(`items ${a} and ${b} are needed for ${made}`);
            await sdk.sendUseItemOnItem(slot(a)!.slot, slot(b)!.slot);
            await listen(() => held(made));   // some things say what you are about to do first
        }
        if (sdk.getState()!.dialog.isOpen) await h.chat();
        if (!held(made)) throw new Error(`could not make item ${made}: ${last()}`);
        await sdk.waitForTicks(1);
    }
    /** Reads the journal, does that step, and again until it says done. A step that changes nothing three times over stops it. */
    async function follow<S extends string>(read: () => Promise<S | 'done'>, steps: Record<S, () => Promise<unknown>>) {
        for (let before = '', same = 0; ;) {
            const step = await read();
            console.log(`next: ${step} | ${h.pos()} hp ${me().hp}`);
            if (step === 'done' || process.env.STEP !== 'go') return;
            same = step === before ? same + 1 : 0; before = step;
            if (same > 2) throw new Error(`stuck on ${step}: ${last()}`);
            await steps[step as S]();
            await sdk.waitForTicks(2); await h.chat(); await bot.closeInterface();
        }
    }
    /** Through the Barbarian Outpost's gate, which only opens after the bar crawl. The outpost lies east of it. */
    async function outpost(inside: boolean) {
        const in_ = () => me().worldX >= 2546 && me().worldX < 2570 && me().worldZ > 3530 && me().worldZ < 3580;
        if (in_() === inside) return;
        await go({ x: inside ? 2544 : 2547, z: 3570 }, 'the outpost gate', 1);
        await use(2115, 'the outpost gate', () => in_() === inside);
    }
    return { outpost, h, me, near, slot, held, last, dead, go, journal, listen, use, talk, useOn, strip, take, eat, pack, pray, dress, buy, tele, pickUp, fight, mix, follow };
}
