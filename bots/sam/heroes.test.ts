import { expect, test } from 'bun:test';
import { readJournal } from './heroes';

const top = 'Achietties will let me into the Heroes\' Guild if I can get:', noFeather = '1) An Entranan firebird feather. I should check if anyone important on Entrana knows where I can find an Entrana firebird.';
const gloves = '1) An Entranan firebird feather. The high priest of Entrana confirmed that a firebird exists on their island and I obtained ice gloves from the Ice Queen', feather = '1) An Entranan firebird feather - I now have one!';
const noEel = '2) A cooked lava eel. I should speak to a fishing expert.', eel = '2) A cooked lava eel - I now have one! He gave me a jar of blamish slime. I oiled a fishing rod.', band = "3) A master thief's armband.";
const phoenix = `${top} ${feather} ${eel} ${band} I worked with the Phoenix Gang when I was searching for the Shield of Arrav.`, arm = `${top} ${noFeather} ${noEel} ${band}`;

test('phoenix: first the feather, then the eel, then the armband', () => {
    for (const [text, step] of [
        ['I can start this quest by speaking to Achietties', 'start'], [`${top} ${noFeather} ${noEel} ${band} I worked with the Phoenix Gang`, 'gloves'], [`${top} ${gloves} ${noEel} ${band}`, 'slime'], [`${top} ${gloves} 2) A cooked lava eel. I can make an oily fishing rod with Gerrant's slime.`, 'feather'],
        [`${top} ${feather} 2) A cooked lava eel. I can make an oily fishing rod with Gerrant's slime.`, 'oil'], [`${top} ${feather} 2) A cooked lava eel. I can catch a lava eel with my oily fishing rod.`, 'fish'], [`${top} ${feather} 2) A cooked lava eel. I now have a raw lava eel, but I need to cook it.`, 'cook'],
        [phoenix, 'straven'], [`${phoenix} I spoke to Straven. He told me that I can get one by stealing Pete's Candlestick`, 'alfonse'], [`${phoenix} Then I told Alfonse the password. He said I should speak to Charlie round the back`, 'charlie'], [`${phoenix} Maybe another player can help me get through this door?`, 'pair'],
        [`${phoenix} As soon as they have given me my candlestick I should head back`, 'armband'], [`${top} ${feather} ${eel} 3) A master thief's armband - I now have one! I have all required items.`, 'finish'], ['QUEST COMPLETE!', 'done'],
    ] as const) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal(`${top} ${feather} ${eel} ${band} something else`)).toThrow();
});

test('black arm: only the way to the candlesticks', () => {
    let page = arm;
    for (const [line, step] of [
        ['Katrine (the leader of the Black Arm Gang in south-west Varrock) can help me.', 'katrine'], ['I should say the password she gave me at the Black Arm hideout', 'grubor'], ['I should speak to other gang members in the hideout for help.', 'trobert'], ['I need to disguise myself as Hartigen the Black Knight', 'garv'],
        ['Now I need to present myself to Grip, the head guard.', 'grip'], ["I can move around the hideout, but now I need Grip's key", 'help'], ['After rewarding the player who assisted me, I should take', 'share'],
    ] as const) { expect([line, readJournal(`${page} ${line}`)]).toEqual([line, step]); }
});
