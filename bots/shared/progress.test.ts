import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadProgress, saveProgress } from './progress';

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
