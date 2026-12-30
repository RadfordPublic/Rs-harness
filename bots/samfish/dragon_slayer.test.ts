import { expect, test } from 'bun:test';
import { readJournal } from './dragon_slayer';

const parts = { maze: "One-third of the map is in Melzar's Maze, near Rimmington.", oracle: 'One-third of the map is hidden, and only the Oracle on Ice Mountain will know where it is.', goblin: 'One-third of the map was stolen by a goblin from the Goblin Village.' };
const struck = "I found the piece of the map that was hidden in Melzar's Maze. I found the piece of the map that was hidden in beneath Ice Mountain. I found the piece of the map that the goblin, Wormbrain, stole. The Duke of Lumbridge gave me an anti-dragonbreath shield.";
test('the open lines of the journal decide', () => {
    for (const [text, step] of [
        ['I should speak to Oziach, who lives by the cliffs', 'oziach'], [`${Object.values(parts).join(' ')} I should ask the Duke of Lumbridge for an anti- dragonbreath shield.`, 'shield'], [Object.values(parts).join(' '), 'wormbrain'], [`${parts.maze} ${parts.oracle}`, 'oracle'],
        [`${parts.maze} she told me the following rhyme:`, 'door'], [parts.maze, 'maze'], [`${struck} I should see if there is a ship for sale in Port Sarim.`, 'ship'], [`${struck} My ship will need some repairs, I still need to find a captain for my ship.`, 'repair'],
        [`${struck} I still need to find a captain for my ship.`, 'ned'], [`${struck} Now I should go to my ship in Port Sarim and set sail`, 'sail'], [`${struck} My ship will need some repairs, Now all I need to do is kill the dragon!`, 'elvarg'], [`${struck} QUEST COMPLETE!`, 'done'],
    ] as const) expect(readJournal(text)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
