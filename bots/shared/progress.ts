import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from 'fs';

// Progress files that survive a crash or a full disk (which once left them empty and every later run died on JSON.parse).

/** Reads `file` over `defaults`. An unreadable file is kept as <file>.bad and the defaults are used. */
export function loadProgress<T extends object>(file: string, defaults: T): T {
    if (!existsSync(file)) return defaults;
    try { return { ...defaults, ...JSON.parse(readFileSync(file, 'utf-8')) }; }
    catch (e) {
        console.log(`progress file unreadable (${e}); starting fresh`);
        try { renameSync(file, `${file}.bad`); } catch {}
        return defaults;
    }
}

/** Read, change, write, for a file several bots share: one at a time, or they overwrite each other's entries. */
export function updateProgress<T extends object>(file: string, defaults: T, change: (p: T) => void) {
    const lock = `${file}.lock`;
    for (;;) {
        try { mkdirSync(lock); break; }
        catch {
            // A bot that was killed mid-save leaves its lock behind.
            try { if (Date.now() - statSync(lock).mtimeMs > 5000) rmdirSync(lock); } catch {}
            Bun.sleepSync(10);
        }
    }
    try { const p = loadProgress(file, defaults); change(p); saveProgress(file, p); }
    finally { try { rmdirSync(lock); } catch {} }
}

/** Writes a temp file and renames it, so a failed write can't truncate the real one. Never throws: a trip matters more. */
export function saveProgress(file: string, data: object) {
    try {
        writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + '\n');
        // Windows refuses the rename while another bot is reading the file.
        for (let tries = 0; ; tries++) try { renameSync(`${file}.tmp`, file); break; } catch (e) { if (tries === 5) throw e; Bun.sleepSync(10); }
    }
    catch (e) { console.log(`progress save failed: ${e}`); }
}
