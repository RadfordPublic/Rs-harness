import { mkdirSync, writeFileSync } from 'fs';
import puppeteer from '../../rs-sdk/node_modules/puppeteer';
import { look, SEQ } from './gear';

// Films a story in the 3D viewer (needs it on :3000) with a made-up world feed, so the real bots and the game server aren't touched.
//   bun tools/highlights/film.ts barrows-seventeen    writes highlights/cast/<post id>.mp4 and .jpg
const DIR = `${import.meta.dir}/../../highlights/cast`, TICK = 600, [W, H] = [960, 540], ZOOM = 1.6;   // the viewer's lens is wide, so only the middle is filmed
type Rec = Record<string, unknown>;
type Beat = { me?: Rec; foe?: Rec; w?: Rec[]; gone?: boolean; cam?: [distance: number, yaw: number, pitch: number, turn?: number] };   // yaw 0 looks north, 512 east; turn is per second
type Scene = { bot: string; at: [x: number, z: number, level: number]; face: [number, number]; foe?: { type: number; at: [number, number] }; beats: Record<number, Beat>; ticks: number };
const DIR8 = { NW: 0, N: 1, NE: 2, W: 3, E: 4, SW: 5, S: 6, SE: 7 }, FOE = 50, ME = 32769;
const go = (...d: (keyof typeof DIR8)[]) => ({ m: d.map(k => DIR8[k]) }), act = (name: string) => ({ an: [SEQ.get(name)!, 0] }), look2 = (x: number, z: number) => ({ fs: [x * 2 + 1, z * 2 + 1] });
const hit = (n: number, left: number) => ({ hm: [[n, n ? 1 : 0]], hp: [left, 100] });
const WHIP = 'slayer_abyssal_whip_attack', CHEST = { x: 3551, z: 9695, l: 0, s: 10, r: 0 };
const rock = (x: number, z: number, d = 0) => ({ e: 'ma', x, z, l: 0, id: 60, h: 0, d });
const SCENES: Record<string, Scene> = {
    'barrows-seventeen': { bot: 'samherb', at: [3549, 9693, 0], face: [3553, 9693], foe: { type: 2026, at: [3553, 9693] }, ticks: 17, beats: {
        0: { cam: [3.1, 60, -230, 12] }, 1: { me: { ...go('E'), fe: FOE }, foe: { ...go('W'), fe: ME, sy: 'You dare disturb my rest!' } }, 2: { me: act(WHIP), foe: hit(21, 70) },
        3: { foe: act('barrow_dharok_crush') }, 4: { me: hit(0, 96) }, 5: { me: act(WHIP), foe: hit(24, 40) }, 7: { me: act(WHIP), foe: hit(34, 0) }, 8: { foe: act('human_death') },
        9: { me: { ...go('E'), fe: -1, ...look2(3551, 9696) } }, 10: { gone: true, cam: [2.7, 1180, -190, 22] }, 11: { me: act('human_openchest') }, 12: { w: [{ e: 'la', ...CHEST, id: 6775 }] }, 13: { me: { ...act('emote_cheer'), ch: 'Chest 454!' } } } },
    'test1-barrows': { bot: 'test1', at: [3551, 9693, 0], face: [3551, 9696], ticks: 17, beats: {
        0: { cam: [2.7, 1180, -190, 20] }, 1: { me: act('human_openchest') }, 2: { w: [{ e: 'la', ...CHEST, id: 6775 }], me: { ch: 'A skirt! A SKIRT!' } }, 3: { me: act('emote_cheer') },
        7: { w: [rock(3550, 9692), rock(3552, 9693, 15)], cam: [3.2, 150, -260, 12] }, 8: { w: [rock(3551, 9692, 5), rock(3549, 9694, 20)], me: { ch: 'Uh oh.' } }, 9: { w: [rock(3551, 9693), rock(3552, 9692, 12)], me: { ...act('human_rockfall'), ...hit(31, 20) } },
        11: { w: [rock(3551, 9693), rock(3550, 9692, 10)], me: hit(20, 0) }, 12: { me: act('human_death') } } },
    // 1971 is Azzanadra as you see it once the quest is done; 1970 is hidden until then.
    'desert-treasure': { bot: 'sam', at: [3233, 9315, 0], face: [3228, 9314], foe: { type: 1971, at: [3228, 9314] }, ticks: 17, beats: {
        0: { cam: [3.4, 1000, -170, 12], me: go('W') }, 1: { me: { ...go('W'), fe: FOE }, foe: { ...go('E'), fe: ME } }, 2: { foe: { sy: 'I knew they could not trap me here for long!' } }, 5: { foe: { sy: 'I knew they could not trap me here for long!' } },
        7: { cam: [2.6, 1260, -130, -12], me: { ch: 'There is a strange wisdom in my mind!' } }, 10: { gone: true, cam: [4.2, 1150, -230, -14], me: { ...act('zaros_vertical_casting'), fe: -1, ...look2(3229, 9314) } }, 11: { w: [{ e: 'ma', x: 3229, z: 9314, l: 0, id: 369, h: 0, d: 0 }] }, 13: { me: act('emote_cheer') } } },
};
export async function film(id: string, out = DIR) {
    const s = SCENES[id]; if (!s) throw new Error(`no scene for ${id}`);
    mkdirSync(out, { recursive: true });
    const [x, z, l] = s.at, lines = Object.values(s.beats).flatMap(b => [b.me?.ch, b.foe?.sy]).filter(Boolean);
    let feed: { send(s: string): unknown } | undefined, k = 100, set = false;
    const send = (o: object) => feed?.send(JSON.stringify(o)), tick = (o: object) => send({ t: 'tick', k: ++k, ms: TICK, ...o });
    const server = Bun.serve({ port: 0, fetch: (r, s) => s.upgrade(r) ? undefined : new Response('film set'), websocket: {
        open(ws) { feed = ws; send({ t: 'hello', v: 2, rev: 289, tick: k, tickMs: TICK, players: 1 }); },
        message(_, m) {
            const o = JSON.parse(String(m));
            if (o.t === 'roster') send({ t: 'roster', k, p: [[1, 'A', x, z, l, 126]], npcs: 1 });
            if (o.t === 'sub' && o.w && !set) { set = true; tick({ reset: 1, w: [{ e: 'za', x: (x & ~7) - 24, z: (z & ~7) - 24, w: 56, h: 56, r: 1 }], p: [{ i: 1, f: 1, x, z, l, ap: look(s.bot).ap, ...look2(...s.face) }], n: s.foe && [{ i: FOE, f: 1, t: s.foe.type, x: s.foe.at[0], z: s.foe.at[1], l, ...look2(x, z) }] }); }   // it asks again when the camera moves, and the scene mustn't start over
        } } });
    const browser = await puppeteer.launch({ headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
    try {
        const page = await browser.newPage(); await page.setViewport({ width: W * ZOOM, height: H * ZOOM });
        // Only hit numbers and its own lines may show.
        await page.evaluateOnNewDocument(`for (const k of ['fillText', 'strokeText']) { const f = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (t, ...a) { if (/^\\d+$/.test(t) || ${JSON.stringify(lines)}.some(l => l.toLowerCase().includes(String(t).trim().toLowerCase()) && String(t).trim().length > 1)) f.call(this, t, ...a); }; }`);
        await page.goto(`http://localhost:3000/?follow=A&live=ws://localhost:${server.port}`);
        await page.waitForFunction('window.mapViewer?.live?.followSlot >= 0', { timeout: 30_000 }); await page.keyboard.press('F1');
        await page.evaluate(`window.cam = ${JSON.stringify(s.beats[0]!.cam)}; window.cut = performance.now();
            const cs = [...document.querySelectorAll('canvas')].filter(c => c.width === ${W * ZOOM}).reverse(), o = document.createElement('canvas'), g = o.getContext('2d'); o.width = ${W}; o.height = ${H}; window.film = o; g.filter = 'brightness(1.45) contrast(1.05)';
            (function f() { const m = mapViewer, [d, y, p, t = 0] = cam; m.live.orbitDistance = d; m.camera.yaw = y + t * (performance.now() - cut) / 1000; m.camera.pitch = p; for (const c of cs) g.drawImage(c, ${-W * (ZOOM - 1) / 2}, ${-H * (ZOOM - 1) / 2}); requestAnimationFrame(f); })()`);
        await Bun.sleep(4500);   // the map streams in
        await page.evaluate(`cut = performance.now(); window.rec = new MediaRecorder(film.captureStream(30), { mimeType: 'video/mp4;codecs=avc1.42E01F', videoBitsPerSecond: 1600000 }); window.parts = []; rec.ondataavailable = e => parts.push(e.data); rec.start()`);
        const stills: string[] = [];
        for (let i = 0; i < s.ticks; i++) {
            const b = s.beats[i] ?? {};
            if (b.cam) await page.evaluate(`cam = ${JSON.stringify(b.cam)}; cut = performance.now()`);
            tick({ p: b.me && [{ i: 1, ...b.me }], n: b.foe && [{ i: FOE, ...b.foe }], rn: b.gone ? [FOE] : undefined, w: b.w });
            await Bun.sleep(TICK);
            stills.push(await page.evaluate(`film.toDataURL('image/jpeg', .85)`) as string);
        }
        const video = await page.evaluate(`new Promise(d => { rec.onstop = () => { const r = new FileReader(); r.onload = () => d(r.result); r.readAsDataURL(new Blob(parts)); }; rec.stop(); })`) as string;
        const bytes = (u: string) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
        writeFileSync(`${out}/${id}.mp4`, bytes(video)); writeFileSync(`${out}/${id}.jpg`, bytes(stills.at(-1)!));
        return stills.map(bytes);
    } finally { await browser.close(); server.stop(true); }
}
if (import.meta.main) { const [id, out] = process.argv.slice(2); const stills = await film(id!, out); if (out) stills.forEach((b, i) => writeFileSync(`${out}/${id}-${String(i).padStart(2, '0')}.jpg`, b)); console.log(id, 'ok'); }
