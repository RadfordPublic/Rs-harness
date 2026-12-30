import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { BARS } from './bar_crawl';

test('every bar has a way, from the one before or where he lands', async () => {
    await initPathfinding();
    const from: Record<string, [number, number]> = { falador: [2965, 3380], varrock: [3212, 3424], karamja: [2956, 3146], gnome: [2467, 3494] };
    let [x, z] = [2546, 3571];
    for (const [name, [, at, how]] of Object.entries(BARS)) {
        if (from[how]) [x, z] = from[how];
        const end = findLongPath(how === 'gnome' ? 1 : 0, x, z, at.x, at.z, 6000).at(-1);
        expect([name, !!end && Math.max(Math.abs(end.x - at.x), Math.abs(end.z - at.z)) <= 2]).toEqual([name, true]);
        [x, z] = [at.x, at.z];
    }
    expect(Object.keys(BARS).length).toBe(10);
}, 60_000);

test('the card tells which bars have signed', async () => {
    const { BARS, signed } = await import('./bar_crawl');
    const card = "The Official Alfred Grimhand Barcrawl! BlueMoon Inn - Completed! Blurberry's Bar - Completed! Dead Man's Chest - Completed! Dragon Inn - Completed! Flying Horse Inn - Completed! Foresters Arms - Completed! Jolly Boar Inn - Completed! Karamja Spirits Bar - Completed! Rising Sun Inn - Not Completed... Rusty Anchor Inn - Completed!";
    expect(Object.keys(BARS).filter(b => !signed(card, b))).toEqual(['Rising Sun']);
});
