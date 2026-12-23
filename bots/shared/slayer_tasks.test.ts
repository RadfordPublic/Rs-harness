import { expect, test } from 'bun:test';
import { parseTask, PLACES } from './slayer_tasks';

// bun test ./bots/shared/slayer_tasks.test.ts   (from rs-sdk/). Wording from slayer_gem.rs2.
test('reads the task and count', () => {
    expect(parseTask("How am I doing so far? You're currently assigned to kill moss\n giant; only 45 more to go.")).toEqual({ name: 'moss giant', left: 45 });
});
test('no task', () => expect(parseTask("You need something new to hunt. Come and see me when you can")).toBeNull());
test('anything else is an error, not "no task"', () => expect(() => parseTask('')).toThrow());
test('every place matches what it hunts', () => {
    for (const [task, npc] of [['wolves', 'White wolf'], ['blue dragons', 'Baby blue dragon'], ['moss giant', 'Moss giant'], ['jellies', 'Jelly']] as const)
        expect(PLACES[task]!.npc.test(npc)).toBe(true);
});
