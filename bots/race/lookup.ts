import { readdirSync, readFileSync } from 'fs';

const ROOT = `${import.meta.dir}/../..`;

/** The lines of a page that fit the words best, with their neighbours, in page order. A rare word counts for more than one that is everywhere. */
export function excerpt(page: string, words: string[], max = 2500) {
    if (page.length <= max) return page;
    const lines = page.split('\n').map(l => l.replace(/ {2,}/g, ' ').replace(/-{4,}/g, '---').slice(0, 600)), low = lines.map(l => l.toLowerCase());
    const worth = words.map(w => 1 / (low.filter(l => l.includes(w)).length || 1)), score = low.map(l => words.reduce((s, w, i) => s + (l.includes(w) ? worth[i]! : 0), 0));
    const keep = new Set<number>();
    let size = 0;
    for (const [i] of [...score.entries()].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]))
        for (const j of [i, i - 1, i + 1]) if (lines[j] !== undefined && !keep.has(j) && size + lines[j]!.length < max) { keep.add(j); size += lines[j]!.length + 1; }
    return [...keep].sort((a, b) => a - b).map((j, n, all) => (n && all[n - 1] !== j - 1 ? '...\n' : '') + lines[j]).join('\n');
}

/** Searches the game guides and the wiki pages. */
export function lookup(query: string) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean), hits: [number, string][] = [];
    for (const d of ['learnings', 'wiki/skills', 'wiki/shops', 'wiki/npcs', 'wiki/items', 'wiki/quests'])
        for (const f of readdirSync(`${ROOT}/${d}`).filter(f => f.endsWith('.md') && !/thieving/i.test(f))) {
            const t = readFileSync(`${ROOT}/${d}/${f}`, 'utf8'), low = `${f} ${t}`.toLowerCase();
            if (words.every(w => low.includes(w))) hits.push([words.filter(w => f.includes(w)).length, `## ${d}/${f}\n${excerpt(t, words)}`]);
        }
    return hits.sort((a, b) => b[0] - a[0]).slice(0, 4).map(h => h[1]).join('\n\n') || 'nothing found';
}
