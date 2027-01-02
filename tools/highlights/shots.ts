import { mkdirSync } from 'fs';
import puppeteer from '../../rs-sdk/node_modules/puppeteer';

// Photographs bots in the 3D viewer (needs the server and the viewer on :3000), without name tags or chat: a bot's name is its login.
//   bun tools/highlights/shots.ts samwood samfish ...   (N=3 shots each, GAP seconds apart, DIST tiles away, TAG=kq names them samwood-kq-0.png, TURN the camera's turn between shots)
// For a portrait in its best gear, saying hello, see film.ts.
const DIR = `${import.meta.dir}/../../highlights/shots`;
const { N = '3', GAP = '3', DIST = '4.5', YAW = '182', PITCH = '-300', TAG = '', TURN = '500', SIZE = '1200x800' } = process.env;

async function shoot(bot: string) {
    mkdirSync(DIR, { recursive: true });
    const browser = await puppeteer.launch({ headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });   // one each: a background tab stops drawing
    const page = await browser.newPage();
    try {
        await page.setViewport({ width: Number(SIZE.split('x')[0]), height: Number(SIZE.split('x')[1]) });
        await page.evaluateOnNewDocument(`for (const k of ['fillText', 'strokeText']) { const f = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (t, ...a) { if (/^\\d+$/.test(t)) f.call(this, t, ...a); }; }`);
        await page.goto(`http://localhost:3000/?follow=${bot}`);
        await page.waitForFunction('window.mapViewer?.live?.followSlot >= 0', { timeout: 45_000 });
        await page.keyboard.press('F1');
        for (let i = 0; i < Number(N); i++) {
            await page.evaluate(`{ const m = window.mapViewer; m.live.orbitDistance = ${DIST}; m.camera.yaw = ${Number(YAW)} + ${i} * ${TURN}; m.camera.pitch = ${PITCH}; }`);
            await Bun.sleep(i ? Number(GAP) * 1000 : 8000);
            const file = `${DIR}/${bot}${TAG && `-${TAG}`}-${i}.png`;
            await page.screenshot({ path: file });
        }
    } finally { await browser.close(); }
}
if (import.meta.main) {
    const results = await Promise.allSettled(process.argv.slice(2).map(b => shoot(b)));
    results.forEach((r, i) => console.log(process.argv[i + 2], r.status === 'fulfilled' ? 'ok' : r.reason));
}
