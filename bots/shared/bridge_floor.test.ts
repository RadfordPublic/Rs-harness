import { expect, test } from 'bun:test';
import './puzzle_client';
import { SceneLite } from '../../server/webclient/src/lite/world/SceneLite';

test('a door over water opens where the map keeps it, one floor up', () => {
    const door = (1530 << 7) | 2, bridged = (x: number) => x === 5;   // the wall is on raw floor 2 at x 5, and on floor 1 at x 6
    const scene = new SceneLite({ mapFlags: (_: number, x: number) => bridged(x) ? 2 : 0, lookup: (layer: number, level: number, x: number) => layer === 0 && level === (bridged(x) ? 2 : 1) ? door : 0 } as any);
    expect(scene.wallType(1, 5, 5)).not.toBe(0); expect(scene.wallType(1, 6, 5)).not.toBe(0);
    scene.delLoc(1, 5, 5, 0); scene.delLoc(1, 6, 5, 0);
    expect(scene.wallType(1, 5, 5)).toBe(0); expect(scene.wallType(1, 6, 5)).toBe(0);
    expect(scene.overlayEntries.size).toBe(2);
    scene.clearZoneOverlay(1, 0, 0);
    expect(scene.overlayEntries.size).toBe(0);
});
