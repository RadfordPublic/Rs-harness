import { expect, test } from 'bun:test';
import { readJournal } from './ikov';

test('the last thing in the journal decides', () => {
    const started = 'Lucien has asked me to retrieve the Staff of Armadyl from the Temple of Ikov.', arrows = `${started} I have entered the Ice Cavern and found some arrows made of ice.`;
    const fought = `${started} another chamber and was attacked by a Fire Warrior! I killed it using arrows made of ice and my trusty bow.`, across = `${fought} My path was blocked by lava. Winelda teleported me across after I got her twenty limpwurt roots.`;
    for (const [text, step] of [
        ['I can start this quest at the Flying Horse Inn', 'start'], [started, 'trap'], [arrows, 'warrior'], [fought, 'winelda'], [`${fought} My path is blocked by lava. Winelda will teleport me across if I first get her twenty limpwurt roots`, 'winelda'],
        [across, 'guardian'], [`${across} I agreed to help the Guardians of Armadyl, I will kill Lucien.`, 'exile'], [`${across} I agreed to help the Guardians of Armadyl. I killed Lucien QUEST COMPLETE!`, 'done'],
    ] as const) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
