import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadProgress, saveProgress, updateProgress } from './progress';

// bun test ./bots/shared/progress.test.ts   (from rs-sdk/)
const file = () => join(mkdtempSync(join(tmpdir(), 'progress-')), 'p.json');

test('round trip, with defaults for missing keys', () => {
    const f = file();
    saveProgress(f, { kills: 3 });
    expect(loadProgress(f, { kills: 0, trips: 0 })).toEqual({ kills: 3, trips: 0 });
});
test('an empty file is set aside, not fatal', () => {
    const f = file();
    writeFileSync(f, '');
    expect(loadProgress(f, { kills: 0 })).toEqual({ kills: 0 });
    expect(existsSync(`${f}.bad`)).toBe(true);
});
test('a failed save leaves the old file alone', () => {
    const f = file();
    saveProgress(f, { kills: 3 });
    mkdirSync(`${f}.tmp`);   // the temp file can't be written
    saveProgress(f, { kills: 4 });
    expect(JSON.parse(readFileSync(f, 'utf-8'))).toEqual({ kills: 3 });
});
test('five bots saving at once lose nothing', async () => {
    const f = file(), mod = join(import.meta.dir, 'progress.ts').replace(/\\/g, '/');
    const code = `import { updateProgress } from '${mod}'; for (let i = 0; i < 20; i++) updateProgress(process.argv.at(-1), { kills: 0 }, p => { p.kills++; });`;
    await Promise.all(Array.from({ length: 5 }, () => Bun.spawn([process.execPath, '-e', code, f], { stdout: 'ignore' }).exited));
    expect(loadProgress(f, { kills: 0 })).toEqual({ kills: 100 });
}, 30_000);
