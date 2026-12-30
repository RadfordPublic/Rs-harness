import { expect, test } from 'bun:test';
import { readJournal } from './pirates_treasure';

test('the journal says what is next', () => {
    const intro = 'I have spoken to Redbeard Frank. He has agreed to tell me the location of some treasure for some Karamja Rum. ', job = `${intro}I have taken employment on the banana plantation, as the Customs Officers might not notice the rum if it is covered in bananas. `;
    for (const [text, step] of [
        ['I can start this quest by speaking to Redbeard Frank', 'start'], [`${intro}I need to go to Karamja and buy some rum.`, 'job'], [`${intro}I have the rum, and now I need to find a way to get the rum off Karamja.`, 'job'],
        [`${job}Now all I need is some rum to hide in the next crate destined for Wydin's store.`, 'rum'], [`${job}I'm sure I will be able to hide my rum in the next crate destined for Wydin's store.`, 'rum'],
        [`${job}I have hidden my rum in the crate. I should fill it with bananas and speak to Luthas`, 'bananas'], [`${job}I have hidden my rum in the crate and filled it with bananas. I should speak to Luthas`, 'ship'],
        [`${intro}I have spoken to Luthas, and the crate has been shipped to Wydin's store in Port Sarim.`, 'store'], [`${intro}I have taken a job at Wydin's store. I now have access to the back room of his shop`, 'search'],
        [`${intro}I have the Karamja Rum. I should take it to Redbeard Frank.`, 'frank'], ['I have given the rum to Redbeard Frank. He has told me', 'chest'], ["The note reads 'Visit the city", 'dig'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect(readJournal(text)).toBe(step);
    expect(() => readJournal('something else')).toThrow();
});
