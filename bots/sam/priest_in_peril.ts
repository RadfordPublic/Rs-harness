import { runScript } from '../../sdk/runner';
import { helpers, type Pt } from '../shared/lib';
import { morytania } from '../shared/morytania';
import { loadProgress, saveProgress } from '../shared/progress';
import { recordTrip } from '../shared/trip';

// Priest in Peril: opens Morytania, where the abyssal demons live. Needs 50 rune essence and a bucket in the bank.
// Each finished step is saved, so it picks up where it stopped. STAGE=n starts from step n.
//   bun --env-file=bots/sam/bot.env bots/sam/priest_in_peril.ts
const DIR = `${import.meta.dir}/../${process.env.BOT_USERNAME}`, FILE = `${DIR}/priest_progress.json`, FOOD = /^shark$/i, WATER = /^bucket of water$/i;
const BANK = { x: 3253, z: 3420 }, KING = { x: 3222, z: 3474 }, TEMPLE = { x: 3406, z: 3488 };
const GRAVES = [[3416, 9890], [3423, 9895], [3428, 9890], [3423, 9884], [3427, 9894], [3427, 9885], [3418, 9894]] as const;

await runScript(async ({ bot, sdk }) => {
    const h = helpers(bot, sdk), { gate } = morytania(bot, sdk), rec = recordTrip(sdk, `${DIR}/trips_progress.json`, FOOD);
    rec.title('Priest in Peril');
    const me = () => sdk.getState()!.player!, saved = loadProgress(FILE, { stage: 0 });
    if (process.env.STAGE) saved.stage = Number(process.env.STAGE);
    const say = (kind: string, text: string) => { rec.note(kind, text); console.log(text); };
    const near = (t: Pt, d: number) => Math.max(Math.abs(me().worldX - t.x), Math.abs(me().worldZ - t.z)) <= d;
    const eat = async () => { if (me().hp < 55 && h.has(FOOD)) await bot.eatFood(FOOD); };
    async function go(t: Pt, label: string, d = 3) {
        for (let i = 0; i < 12 && !near(t, d); i++) { await eat(); await bot.walkTo(t.x, t.z, Math.max(0, d - 1)); }
        if (!near(t, d)) throw new Error(`stuck: could not reach ${label} from ${h.pos()}`);
    }
    const loc = async (name: RegExp, x?: number, z?: number) => (await sdk.scanNearbyLocs(20)).filter(l => name.test(l.name) && (x === undefined || Math.abs(l.x - x) <= 1 && Math.abs(l.z - z!) <= 1)).sort((a, b) => a.distance - b.distance)[0];
    // Uses something until `ok`, reading any dialogue on the way. Returns what was said.
    async function use(what: string, find: () => ReturnType<typeof loc>, option: RegExp, ok: (said: string) => boolean, answers: RegExp[] = []) {
        let said = '';
        for (let i = 0; i < 6 && !ok(said); i++) {
            const l = await find();
            if (!l) { await sdk.waitForTicks(3); continue; }
            await bot.interactLoc(l, option);
            await sdk.waitForCondition(s => ok(said) || s.dialog.isOpen, 6_000).catch(() => {});
            said += await h.chat(answers);
        }
        if (!ok(said)) throw new Error(`stuck: ${what} at ${h.pos()}: ${said.slice(-200)} | ${h.messages().slice(-2).join(' ')}`);
        return said;
    }
    async function talk(who: RegExp, answers: RegExp[], expect: RegExp) {
        for (let i = 0; i < 4; i++) {
            const r = await bot.talkTo(who);
            if (!r.success) { await sdk.waitForTicks(3); continue; }
            const said = await h.chat(answers);
            if (expect.test(said)) return said;
            console.log(`heard: ${said.slice(0, 300)}`);
        }
        throw new Error(`stuck: ${who} never said ${expect}`);
    }

    async function surface() {
        if (me().worldZ < 6400) return;
        if (me().worldX > 3431) await gate(3431, 9897, 'out');
        if (me().worldZ < 9895) await gate(3405, 9895, 'up');
        await go({ x: 3405, z: 9905 }, 'the crypt ladder');
        await use('crypt ladder', () => loc(/ladder/i), /climb-up/i, () => me().worldZ < 6400);
    }
    const crypt = () => me().worldZ > 6400 ? Promise.resolve('') : go({ x: 3405, z: 3505 }, 'the mausoleum')
        .then(() => use('mausoleum trapdoor', () => loc(/trapdoor/i, 3405, 3507), /open|climb-down/i, () => me().worldZ > 6400));
    const inside = () => me().worldX >= 3409 && me().worldZ > 3400 && me().worldZ < 3500;
    async function intoTemple() {
        if (inside()) return;
        await surface();
        await go(TEMPLE, 'the temple', 2);
        for (let i = 0; i < 5 && !inside(); i++) {
            const d = await loc(/^large door$/i);
            if (d) await bot.interactLoc(d, /^open$/i);
            await sdk.waitForTicks(2);
            await bot.walkTo(3410, 3488, 0);
        }
        if (!inside()) throw new Error(`stuck: temple door at ${h.pos()}: ${h.messages().slice(-2).join(' ')}`);
    }
    async function outOfTemple() {
        while (me().level > 0) await down();
        for (let i = 0; i < 5 && inside(); i++) {
            await go({ x: 3410, z: 3488 }, 'the temple door', 1);
            const d = await loc(/^large door$/i);
            if (d) await bot.interactLoc(d, /^open$/i);
            await sdk.waitForTicks(2);
            await bot.walkTo(3405, 3488, 0);
        }
        if (inside()) throw new Error(`stuck: inside the temple at ${h.pos()}`);
    }
    async function down() {
        const from = me().level;
        await go(from === 2 ? { x: 3410, z: 3486 } : { x: 3416, z: 3486 }, 'the way down', 2);
        await use('temple stairs down', () => from === 2 ? loc(/ladder/i, 3410, 3485) : loc(/stair/i, 3417, 3485), /climb-down/i, () => me().level < from);
    }
    async function upstairs() {
        await intoTemple();
        if (me().level === 0) { await go({ x: 3416, z: 3486 }, 'the stairs', 2); await use('temple stairs', () => loc(/stair/i, 3417, 3485), /climb-up/i, () => me().level === 1); }
        if (me().level === 1) { await go({ x: 3411, z: 3486 }, 'the ladder', 2); await use('temple ladder', () => loc(/ladder/i, 3410, 3485), /climb-up/i, () => me().level === 2); }
        await go({ x: 3414, z: 3489 }, 'the cell', 1);
    }
    async function pack(items: [RegExp, number][]) {
        if (inside() || me().level > 0) await outOfTemple();
        await surface();
        await go(BANK, 'Varrock east bank');
        if (!(await bot.openBank()).success) throw new Error("the bank won't open");
        while (sdk.getInventory().length) await bot.depositItem(sdk.getInventory()[0]!, -1);
        for (const [re, n] of items) if (!(await bot.withdrawItem(re, n)).success) throw new Error(`not in the bank: ${re}`);
        await bot.closeBank();
    }
    // Kills the nearest `name` and picks up `key` if it drops.
    async function kill(name: RegExp, key?: RegExp) {
        await eat();
        const n = sdk.findNearbyNpc(name, { reachable: true });
        if (!n) return false;
        if (!(await bot.attack(n)).success) return false;
        for (let i = 0; i < 60; i++) {
            await sdk.waitForTicks(2); await eat();
            if (!sdk.getState()!.nearbyNpcs.some(x => x.index === n.index && x.healthPercent !== 0)) break;
        }
        await sdk.waitForTicks(4);
        if (key) { const g = sdk.getState()!.groundItems.find(i => key.test(i.name)); if (g) await bot.pickupItem(g); }
        return true;
    }

    const steps: [string, () => Promise<void>][] = [
        ['Packing for the quest.', () => pack([[/^bucket$/i, 1], [FOOD, 15]])],
        ['Asking King Roald for work.', async () => { await go(KING, 'King Roald', 4); await talk(/^king roald$/i, [/^sure/i], /old codger|where am i supposed/i); }],
        ['Knocking at the temple. The voices inside want a dog killed.', async () => {
            await go(TEMPLE, 'the temple', 2);
            await use('temple door', () => loc(/^large door$/i), /knock/i, said => /mausoleum/i.test(said), [/^roald sent me/i, /^sure/i]);
        }],
        ['Killing the dog in the crypt.', async () => {
            await crypt(); await go({ x: 3405, z: 9901 }, 'the temple guardian', 3);
            let dead = false;   // the king notices if it isn't
            for (let i = 0; i < 10 && !dead; i++) { dead = await kill(/^temple guardian$/i); if (!dead) await sdk.waitForTicks(5); }
            if (!dead) throw new Error(`stuck: could not kill the dog: ${h.messages().slice(-3).join(' ')}`);
        }],
        ['Telling the king. He is not pleased.', async () => { await surface(); await go(KING, 'King Roald', 4); await talk(/^king roald$/i, [], /did what|need to shout/i); }],
        ['Fighting the monks for a key.', async () => {
            await intoTemple();
            for (let i = 0; i < 40 && !h.has(/^golden key$/i); i++) if (!(await kill(/^monk of zamorak$/i, /^golden key$/i))) await sdk.waitForTicks(5);
            if (!h.has(/^golden key$/i)) throw new Error('stuck: no golden key dropped');
        }],
        ['Finding the real priest, locked in upstairs.', async () => {
            await upstairs();
            await use('cell door', () => loc(/^cell door$/i), /talk-through/i, said => /key/i.test(said), [/tell me anyway/i, /^yes/i]);
        }],
        ['Swapping the golden key for the real one at the graves.', async () => {
            await outOfTemple(); await crypt(); await gate(3405, 9895, 'down');
            for (const [x, z] of GRAVES) {
                if (h.has(/^iron key$/i)) break;
                await go({ x, z }, 'a monument', 2);
                const m = await loc(/^monument$/i, x, z);
                if (m) { await bot.useItemOnLoc(/^golden key$/i, m); await sdk.waitForTicks(2); await h.chat(); }
            }
            if (!h.has(/^iron key$/i)) throw new Error('stuck: no monument took the golden key');
            const well = await loc(/^well$/i);
            for (let i = 0; i < 3 && !h.has(WATER); i++) { await go({ x: 3423, z: 9889 }, 'the well', 3); await bot.useItemOnLoc(/^bucket$/i, (await loc(/^well$/i)) ?? well!); await sdk.waitForTicks(3); }
            if (!h.has(WATER)) throw new Error('stuck: the bucket is still empty');
        }],
        ['Freeing Drezel and trapping the vampire with holy water.', async () => {
            await surface(); await upstairs();
            if (h.has(/^iron key$/i)) { await bot.useItemOnLoc(/^iron key$/i, (await loc(/^cell door$/i))!); await sdk.waitForTicks(2); await h.chat(); }
            for (let i = 0; i < 5 && me().worldX < 3416; i++) { await bot.interactLoc((await loc(/door$/i, 3415, 3489))!, /open/i); await sdk.waitForTicks(2); await bot.walkTo(3417, 3488, 0); }
            await bot.talkTo(/^drezel$/i); await h.chat(); await sdk.waitForTicks(2);
            for (let i = 0; i < 5 && me().worldX > 3415; i++) { await bot.interactLoc((await loc(/door$/i, 3415, 3489))!, /open/i); await sdk.waitForTicks(2); await bot.walkTo(3414, 3489, 0); }
            for (let i = 0; i < 4 && h.has(WATER); i++) { await bot.useItemOnLoc(WATER, (await loc(/^coffin$/i))!); await sdk.waitForTicks(4); await h.chat(); }
            if (h.has(WATER)) throw new Error('stuck: the holy water is not poured');
            for (let i = 0; i < 5 && me().worldX < 3416; i++) { await bot.interactLoc((await loc(/door$/i, 3415, 3489))!, /open/i); await sdk.waitForTicks(2); await bot.walkTo(3417, 3488, 0); }
            console.log((await bot.talkTo(/^drezel$/i)).message, await h.chat());
            for (let i = 0; i < 5 && me().worldX > 3415; i++) { await bot.interactLoc((await loc(/door$/i, 3415, 3489))!, /open/i); await sdk.waitForTicks(2); await bot.walkTo(3414, 3489, 0); }
        }],
        ...[27, 23].map((n, i): [string, () => Promise<void>] => [`Carrying ${n} rune essence to clean the river.`, async () => {
            await pack([[/^rune essence$/i, n]]);
            await crypt(); await gate(3405, 9895, 'down'); await gate(3431, 9897, 'in');
            await go({ x: 3439, z: 9895 }, 'Drezel', 3);
            for (let j = 0; j < 4 && h.has(/^rune essence$/i); j++) { await bot.talkTo(/^drezel$/i); await h.chat(); await sdk.waitForTicks(2); }
            if (h.has(/^rune essence$/i)) throw new Error('stuck: Drezel did not take the essence');
            if (i) { await bot.closeInterface(); await sdk.waitForTicks(3); if (!h.has(/wolfbane/i)) throw new Error('stuck: no Wolfbane, so the quest is not finished'); }
        }]),
        ['Asking Drezel to open the way to Morytania.', async () => { await talk(/^drezel$/i, [], /morytania|werewol/i); }],
    ];

    let outcome = 'Stopped';
    try {
        for (; saved.stage < steps.length; saved.stage++, saveProgress(FILE, saved)) {
            const [text, run] = steps[saved.stage]!;
            say('quest', text);
            await run();
        }
        outcome = 'Quest complete';
        say('quest', 'Priest in Peril is done. The road to the whip is open.');
        console.log('done: Priest in Peril');
    } finally { rec.stop(`${outcome}.`); }
}, { timeout: 90 * 60_000 });
