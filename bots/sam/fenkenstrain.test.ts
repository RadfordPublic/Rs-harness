import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './fenkenstrain';

test('the journal decides', () => {
    const spoke = 'I spoke to Fenkenstrain, who wanted me to find him some body parts so that he could build a creature. ', gave = spoke + 'I gave a torso, some arms and legs, and a head to Fenkenstrain, who then wanted a needle and 5 lots of thread, so that he could sew the bodyparts together and create his creature. ';
    const sewn = gave + 'I brought Fenkenstrain a needle and 5 quantities of thread. ', fixed = sewn + 'I repaired the lightning conductor, and Fenkenstrain brought the Creature to life. ', told = fixed + "The Creature went on a rampage, and Fenkenstrain sent me up to the Tower to destroy it. The Creature convinced me to stop Fenkenstrain's experiments once and for all, and has told me the true history of Fenkenstrain's treachery. ";
    const lines: [string, string][] = [
        ['I can start this quest by reading the signpost in the centre of Canifis.', 'start'], ['I should go up to the castle and speak to Dr Fenkenstrain.', 'start'], [spoke + 'I need to find these body parts for Fenkenstrain: a pair of arms', 'parts'],
        [gave + 'I need to bring Fenkenstrain a needle and 5 quantities of thread.', 'needle'], [sewn + 'Fenkenstrain has ordered me to repair the lightning conductor.', 'conductor'], [fixed + 'Fenkenstrain wants to talk to me.', 'worked'],
        [fixed + 'The Creature went on a rampage, and Fenkenstrain wants me to go up the Tower to destroy it.', 'creature'], [told + "I must find a way to stop Fenkenstrain's experiments.", 'ring'], [told + "I stole Fenkenstrain's Ring of Charos, and he released me from his service. QUEST COMPLETE!", 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 6000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
