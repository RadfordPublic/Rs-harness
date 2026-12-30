import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { AT, BALLS, readJournal } from './death_plateau';

const offer = 'I have offered to help Denulth by finding another way up Death Plateau. ', room = 'I also need to find the combination to the equipment room and unlock the door. ', open = 'I have found the combination to the equipment room and unlocked the door. ';
const balls = 'I put the stone balls in the right places on the stone mechanism and unlocked the door. ', hut = "I found the sherpa's house. Tenzing will show me a secret way up Death Plateau if I get him some items: ";
test('the journal decides', () => {
    const quiet = "The equipment room guard is staying at the local inn, the Toad and Chicken. The guard wouldn't talk to me! ", drink = quiet + 'I bought the guard a drink and he seemed more helpful. ', iou = drink + 'I gambled with the guard until he ran out of money. He wrote me an IOU. ';
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Denulth', 'start'], [offer + room, 'eohric'], [offer + room + 'Eohric said that the equipment room guard is staying at the local inn', 'harold'], [offer + room + quiet, 'eohric'],
        [offer + room + quiet + 'Eohric says to buy the guard a drink', 'harold'], [offer + room + drink, 'gamble'], [offer + room + iou, 'read'], [offer + room + iou + 'It turned out the IOU was written on the back', 'balls'],
        [offer + open + iou + balls, 'saba'], [offer + open + balls + 'Saba says that there is a sherpa living nearby', 'boots'], [offer + open + balls + hut + 'Tenzing gave me his climbing boots', 'dunstan'],
        [offer + open + balls + hut + 'Dunstan will help me if I get his son signed up', 'cert'], [offer + open + balls + hut + 'Dunstan will help me if... Denulth gave me a certificate to prove', 'dunstan'],
        [offer + open + balls + hut + 'I have given Dunstan the certificate. I will need an Iron bar', 'dunstan'], [offer + open + balls + hut + 'I have given Dunstan the certificate. Dunstan made me the Spiked boots.', 'tenzing'],
        [offer + open + balls + "I found the sherpa's house. I gave Tenzing the ten loaves. I need to check that the secret way is safe. Dunstan made me the Spiked boots.", 'scout'],
        [open + balls + "I gave Tenzing the ten loaves. I should go and tell Denulth I've completed my mission.", 'tell'], ["I'm now an honorary member of the Imperial Guard", 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('the balls lie as the note says', () => {
    const { red, blue, yellow, purple, green } = BALLS;
    expect([red[2] > blue[2], yellow[2] < purple[2], green[2] > purple[2], blue[1] < yellow[1], purple[1] > red[1]]).toEqual(Array(5).fill(true));
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad: string[] = [];
    for (const [a, b] of [['seers', 'baker'], ['furnace', 'rods'], ['rods', 'river'], ['river', 'smith'], ['smith', 'denulth'], ['denulth', 'castle'], ['castle', 'inn'], ['inn', 'innStairs'], ['denulth', 'cave'], ['cave', 'hut'], ['hut', 'smith']] as const) {
        const e = findLongPath(0, AT[a].x, AT[a].z, AT[b].x, AT[b].z, 3000).at(-1);
        if (!e || Math.max(Math.abs(e.x - AT[b].x), Math.abs(e.z - AT[b].z)) > 2) bad.push(`${a}-${b} ends ${e?.x},${e?.z}`);
    }
    expect(bad).toEqual([]);
}, 60_000);
