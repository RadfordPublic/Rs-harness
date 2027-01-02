import { Database } from 'bun:sqlite';
import { readFileSync } from 'fs';
import { PERSONAS } from './personas';
import { decode } from './save';

// How a bot looks in the best gear it owns (ranged if personas.ts says so, else melee), worked out from its save, so a new item shows up in the next clip by itself.
const SERVER = `${import.meta.dir}/../../rs-sdk/server`, CONTENT = `${SERVER}/content`;
const SLOTS = ['hat', 'back', 'front', 'righthand', 'torso', 'lefthand', 'arms', 'legs', 'head', 'hands', 'feet', 'jaw'];   // 12 slots, in the order the client wants them
const pack = (kind: string) => [...readFileSync(`${CONTENT}/pack/${kind}.pack`, 'utf8').matchAll(/^(\d+)=(.+?)\r?$/gm)].map(m => [m[2]!, Number(m[1])] as const);
export const SEQ = new Map(pack('seq'));
type Worn = { id: number; name: string; slot: number; hides: number[]; score: number; ranged: number; param: Record<string, string> };
const ids = new Map(pack('obj')), items = new Map<number, Worn>();
for (const file of new Bun.Glob('**/*.obj').scanSync(`${CONTENT}/scripts`))
    for (const block of readFileSync(`${CONTENT}/scripts/${file}`, 'utf8').replace(/\r/g, '').split(/^(?=\[)/m)) {
        const id = ids.get(/^\[(.+)\]/.exec(block)?.[1] ?? ''), field = (k: string) => new RegExp(`^${k}=(.+)`, 'm').exec(block)?.[1];
        const slot = SLOTS.indexOf(field('wearpos') ?? '');
        if (id === undefined || slot < 0) continue;
        const param = Object.fromEntries([...block.matchAll(/^param=([^,\n]+),(.+)/gm)].map(m => [m[1]!, m[2]!])), n = (k: string) => Number(param[k] ?? 0);
        const guard = (n('stabdefence') + n('slashdefence') + n('crushdefence') + n('rangedefence')) / 4;
        const score = 4 * n('strengthbonus') + Math.max(n('stabattack'), n('slashattack'), n('crushattack')) + guard, ranged = 3 * n('rangeattack') + guard;
        items.set(id, { id, name: field('name') ?? '', slot, hides: ['wearpos2', 'wearpos3'].map(k => SLOTS.indexOf(field(k) ?? '')).filter(s => s >= 0), score, ranged, param });
    }

/** `wear`: items by name that go on instead of its own pick, for a story about one of them. */
export function look(bot: string, wear: string[] = []) {
    const db = new Database(`${SERVER}/engine/data/market.sqlite`, { readonly: true });
    const row = db.query<{ save: Uint8Array }, [string]>('SELECT save FROM accounts WHERE owner=?').get(bot);
    if (!row) throw new Error(`no save for ${bot}`);
    const save = Buffer.from(row.save), worn: (Worn | undefined)[] = [], by = PERSONAS[bot]?.ranged ? 'ranged' : 'score';
    // shortcut: doesn't check levels or quests, the bots that fight have them; check when a low-level one gets a clip.
    for (const id of decode(save).items.keys()) {
        const o = items.get(id);
        if (o && o[by] > (worn[o.slot]?.[by] ?? 0) && !(by === 'score' && o.slot === 3 && o.hides.includes(5))) worn[o.slot] = o;
    }
    if (worn[3]?.hides.includes(5)) worn[5] = undefined;   // a bow takes both hands
    for (const name of wear) {
        const o = [...items.values()].find(i => i.name === name);
        if (!o) throw new Error(`nothing to wear called ${name}`);
        worn[o.slot] = o; for (const s of o.hides) worn[s] = undefined;
    }
    const body = [...save.subarray(9, 16)], kit: Record<number, number> = { 8: body[0]!, 11: body[1]!, 4: body[2]!, 6: body[3]!, 9: body[4]!, 7: body[5]!, 10: body[6]! };
    const hidden = new Set(worn.flatMap(o => o?.hides ?? [])), out: number[] = [save[21]!, 0], p2 = (v: number) => out.push(v >> 8 & 255, v & 255);
    for (let s = 0; s < 12; s++) {
        const part = hidden.has(s) ? 0 : worn[s] ? 0x200 + worn[s]!.id : (kit[s] ?? 255) === 255 ? 0 : 0x100 + kit[s]!;
        if (part) p2(part); else out.push(0);
    }
    out.push(...save.subarray(16, 21));
    const hand = worn[3]?.param ?? {}, seq = (k: string, usual: string) => p2(SEQ.get(hand[k] ?? usual)!);
    seq('ready_baseanim', 'human_ready'); seq('turnonspot_baseanim', 'human_turnonspot');
    for (const d of 'fblr') seq(`walk_${d}_baseanim`, `human_walk_${d}`);
    seq('running_baseanim', 'human_running');
    // Its name is its login, so the actor goes by another one.
    for (let i = 7, v = 1n; i >= 0; i--) out.push(Number(v >> BigInt(i * 8) & 255n));
    out.push(126, 0, 0);
    return { ap: Buffer.from(out).toString('base64'), worn: worn.filter(Boolean).map(o => o!.name.replace(/ \d+$/, '')), attack: SEQ.get(hand['slashattack_anim'] ?? 'human_sword_slash') };
}
if (import.meta.main) for (const b of process.argv.slice(2)) { const l = look(b); console.log(b, l.attack, l.worn.join(', ')); }
