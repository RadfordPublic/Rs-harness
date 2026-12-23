import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';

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

/** Writes a temp file and renames it, so a failed write can't truncate the real one. Never throws: a trip matters more. */
export function saveProgress(file: string, data: object) {
    try { writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + '\n'); renameSync(`${file}.tmp`, file); }
    catch (e) { console.log(`progress save failed: ${e}`); }
}
