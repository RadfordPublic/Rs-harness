import type { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk';
import type { questing } from './quest';

// The mountain above Burthorpe: Tenzing's hut, the rocks, the arena, the pass, and the troll stronghold down to its cells. Needs Troll Stronghold started.
const BOOTS = 3105, TENZING = 1071;
const LOC = { hutDoor: 3745, hutBack: 3746, stile: 3730, rocks: 3748, slopeDown: 3790, slopeUp: 3791, arenaIn: 3782, arenaOut: 3785, passIn: 3757, passOut: 3758, stronghold: 3771, up: 3788, down: 3789, prison: 3780 };
/** The way up, leg by leg: walk from `from` to `to` on `level`. The doors, rocks and stairs between them are clicked. */
export const LEGS: Record<string, { level: number; from: [number, number]; to: [number, number] }> = {
    stile: { level: 0, from: [2820, 3558], to: [2817, 3561] }, rocks: { level: 0, from: [2817, 3564], to: [2856, 3611] }, ledge: { level: 0, from: [2856, 3613], to: [2858, 3626] },
    slope: { level: 0, from: [2861, 3626], to: [2877, 3622] }, arena: { level: 0, from: [2881, 3622], to: [2896, 3618] }, across: { level: 0, from: [2897, 3618], to: [2916, 3628] },
    pass: { level: 0, from: [2916, 3630], to: [2904, 3643] }, tunnel: { level: 0, from: [2907, 10019], to: [2907, 10035] }, door: { level: 0, from: [2908, 3654], to: [2841, 3689] },
    general: { level: 2, from: [2837, 10090], to: [2831, 10088] }, stairs: { level: 2, from: [2831, 10088], to: [2845, 10108] }, prison: { level: 1, from: [2841, 10108], to: [2847, 10107] },
    cellar: { level: 1, from: [2849, 10107], to: [2851, 10107] }, cells: { level: 0, from: [2850, 10107], to: [2833, 10079] },
};

type Todo = () => Promise<unknown>;
export function trollheim(bot: BotActions, sdk: BotSDK, q: ReturnType<typeof questing>) {
    const at = () => ({ x: q.me().worldX, z: q.me().worldZ, level: q.me().level });
    const leg = async (name: string) => { await q.eat(); const [x, z] = LEGS[name]!.to; await q.go({ x, z }, name, 1); await q.eat(); };
    /** Inside the stronghold, any floor. */
    const inside = () => at().z > 10040 && at().x < 2870;
    async function boots() {
        await q.go({ x: 2823, z: 3555 }, "Tenzing's hut", 1); await q.use(LOC.hutDoor, "Tenzing's door", () => at().x < 2823);
        if (!q.held(BOOTS)) {
            await bot.talkTo(sdk.getNearbyNpcs().find(n => n.id === TENZING)!);
            for (let i = 0; i < 30 && !q.held(BOOTS); i++) {   // his menu comes back round, so stop at the first pair
                const pick = sdk.getDialog()?.options.find(o => /buy some climbing boots|OK, sounds good/i.test(o.text));
                if (sdk.getState()!.dialog.isOpen) await sdk.sendClickDialog(pick?.index ?? 0);
                await sdk.waitForTicks(2);
            }
            await bot.closeInterface();
        }
        await bot.equipItem(q.slot(BOOTS)!);
        if (!sdk.getEquipment().some(e => e.id === BOOTS)) throw new Error(`the boots won't go on: ${q.last()}`);
    }
    /** From wherever `kit` leaves him up to the arena's gate. `yard` is anything to do among Tenzing's chickens. */
    async function climb(kit: Todo, yard: Todo) {
        await kit(); await boots();
        await q.use(LOC.hutBack, 'the back door', () => at().z >= 3558); await yard(); await leg('stile'); await q.use(LOC.stile, 'the stile', () => at().z >= 3563);
        await leg('rocks'); await q.use(LOC.rocks, 'the rocks', () => at().z >= 3613);
        await leg('ledge'); await q.use(LOC.slopeDown, 'the slope', () => at().x >= 2861);
        await leg('slope'); await q.use(LOC.slopeUp, 'the next slope', () => at().x >= 2880);
        await leg('arena'); await q.use(LOC.arenaIn, 'the arena gate', () => at().x >= 2897);
    }
    const arena = () => at().x >= 2897 && at().x <= 2925 && at().z >= 3600 && at().z <= 3645;
    /** From the arena into the stronghold's top floor. */
    async function enter(kit: Todo, yard: Todo = async () => {}) {
        if (inside()) return;
        if (at().z < 3655 && !arena()) await climb(kit, yard);
        if (arena()) {
            if (at().z <= 3628) { await leg('across'); await q.use(LOC.arenaOut, 'the far gate', () => at().z >= 3629); }
            await leg('pass'); await q.use(LOC.passIn, 'the pass', () => at().z > 9000);
            await leg('tunnel'); await q.use(LOC.passOut, 'the end of the pass', () => at().z < 9000);
        }
        await leg('door'); await q.use(LOC.stronghold, 'the stronghold', inside);
    }
    async function toCells(kit: Todo) {
        await enter(kit);
        if (at().level === 2) { await leg('stairs'); await q.use(LOC.down, 'the stairs', () => at().level === 1); }
        if (at().level === 1) {
            if (at().x < 2848) { await leg('prison'); await q.use(LOC.prison, 'the prison door', () => at().x >= 2848); }
            await leg('cellar'); await q.use(LOC.down, 'the prison stairs', () => at().level === 0);
        }
    }
    async function leaveCells() {
        if (at().level === 0) { await q.go({ x: 2851, z: 10107 }, 'the prison stairs', 1); await q.use(LOC.up, 'the prison stairs', () => at().level === 1); }
        if (at().level === 1 && at().x >= 2848 && at().z > 10100) await q.use(LOC.prison, 'the prison door', () => at().x < 2848);
    }
    /** The floor with the kitchen, Ug, Aga and Arrg, from anywhere. */
    async function floorOne(kit: Todo, yard?: Todo) {
        await enter(kit, yard);
        if (at().level === 2) { await leg('stairs'); await q.use(LOC.down, 'the stairs', () => at().level === 1); }
        await leaveCells();
    }
    return { at, leg, inside, arena, climb, enter, toCells, leaveCells, floorOne };
}
