import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { inDesert } from './lib';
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
test('everything Turael gives has a place: he never swaps his own tasks', () => {
    const cfg = (f: string) => readFileSync(`${import.meta.dir}/../../server/content/scripts/skill_slayer/configs/${f}`, 'utf8');
    const master = cfg('slayer_master_tasks.dbrow').split('[turael_task_table]')[1]!.split('\n[')[0]!, tasks = cfg('slayer_tasks.dbrow'), names = cfg('task_name.enum');
    const given = [...master.matchAll(/data=task,(\w+)/g)].map(([, row]) => {
        const id = tasks.split(`[${row}]`)[1]!.match(/data=task,\^(\w+)/)![1];
        return names.match(new RegExp(`val=\\^${id},(.+)`))![1]!.trim().toLowerCase();
    });
    expect(given.length).toBeGreaterThan(15);
    expect(given.filter(n => !PLACES[n])).toEqual([]);
});
test('the desert starts at Shantay\'s gate, not in Al Kharid', () => {
    expect([[3304, 3115], [3269, 3133], [3227, 3111]].map(([x, z]) => inDesert({ x: x!, z: z! }))).toEqual([true, true, true]);
    expect([[3304, 3118], [3269, 3167], [3298, 3299], [3222, 3218], [3099, 3258], [3499, 9511]].map(([x, z]) => inDesert({ x: x!, z: z! }))).toEqual([false, false, false, false, false, false]);
});
