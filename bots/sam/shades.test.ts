import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, wallLevel, WALKS } from './shades';

test('the journal decides', () => {
    const made = "I can start this quest by exploring the town of Mort'ton which is accessible from the southern edge of Mort Myre. I made my way down through Mort Myre and found the town of Mort'ton. I discovered a diary which had some notes on a special serum in it. I made the serum. ";
    const killing = made + "I made serum 207 from tarromin, water and ashes by using Herbi Flax's diary. I wonder what the serum is used for? I used the serum on a local NPC and I've been able to ask a few questions about the place. I talked to Razmire Keelgan and he asked me to kill five shades for him. He seems to hate them! ";
    const shown = killing + "I've killed five shades and showed the remains to Razmire. Razmire told me to show the remains to Ulsquire. ", ulsquire = shown + 'I showed Ulsquire the shade remains and he gave me some information which may be useful. ';
    const rebuilt = ulsquire + "Ulsquire seems to know a lot about this area, he's quite interested in 'Flaemtaer temple' and wishes he could rebuild it. ", light = rebuilt + 'I helped rebuild the temple using limestone bricks, wooden planks and nails. ', oil = light + 'I placed a flask of olive oil in the flame and it became sacred oil. ', logs = oil + 'I used sacred oil on logs turning them into pyre logs. ', placed = logs + 'I placed some pyre logs onto a funeral pyre. ';
    const lines: [string, string][] = [
        ["I can start this quest by exploring the town of Mort'ton which is accessible from the southern edge of Mort Myre.", 'diary'], ["I made my way down through Mort Myre and I found the town of Mort'ton. I've found a diary which has some interesting notes in it.", 'serum'], [made + 'I made serum 207 from tarromin, water and ashes. I wonder what the serum is used for?', 'ask'],
        [killing, 'kill'], [killing + "I've killed four shades, I need to kill another one.", 'kill'], [killing + "I've killed all five shades, I should return to Razmire now.", 'remains'], [shown + 'I should show the shade remains to Ulsquire.', 'show'], [ulsquire + 'Ulsquire seems to know a lot about this area, maybe if I investigate around here a little more I can help the locals.', 'temple'],
        [ulsquire + "Ulsquire seems to know a lot about this area, he's quite interested in 'Flaemtaer temple' and wishes he could rebuild it.", 'build'], [rebuilt + "I've started rebuilding the temple using limestone bricks.", 'build'], [light + 'There must be some way to make use of the altar that appears in the middle of the temple.', 'oil'],
        [oil + 'Ulsquire said something about putting the Shades to rest by giving them a holy cremation, maybe this oil can help?', 'logs'], [logs + 'I have some pyre logs, perhaps I can use these somehow.', 'burn'], [logs + 'Maybe the pyre logs are connected to the Shade remains?', 'burn'],
        [placed + 'I need to put the shade remains on the funeral pyre and then light it', 'burn'], [placed + 'I placed the shade remains on the pyre and set it on fire in order to put the Shades to rest. The shades spirit was released, I should tell Ulsquire.', 'tell'], [placed + 'QUEST COMPLETE!', 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('walls count up to ten, corners too', () => expect([4068, 4078, 4079, 4089, 4090].map(wallLevel)).toEqual([0, 10, 0, 10, undefined]));
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 6000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
