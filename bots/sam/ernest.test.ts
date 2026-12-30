import { expect, test } from 'bun:test';
import { plan, readJournal, roomAt } from './ernest';

test('there is a way through the levers to the oil can and back out', () => {
    let down = 0;
    for (const [from, to] of [[7, 9], [9, 7]] as const) {
        const moves = plan({ room: from, down }, to);
        for (const m of moves) if ('lever' in m) down ^= 1 << m.lever;
        expect('door' in moves.at(-1)!).toBe(true);
        expect(moves.length).toBeLessThan(25);
    }
    expect(() => plan({ room: 7, down: 0 }, 10)).toThrow();
});
test('each lever and the oil can are in the room the plan says', () => {
    expect([roomAt(3117, 9753), roomAt(3092, 9755), roomAt(3112, 9760), roomAt(3108, 9767), roomAt(3097, 9767), roomAt(3102, 9755)]).toEqual([7, 9, 4, 4, 3, 7]);
});
test('the journal says what comes next', () => {
    expect(readJournal('I can start this quest by speaking to Veronica')).toBe('start');
    expect(readJournal("I have spoken to Veronica I need to find Ernest He went into Draynor Manor and hasn't returned")).toBe('find');
    expect(readJournal("I have spoken to Veronica I've spoken to Dr Oddenstein, and discovered Ernest is a chicken I need to bring Dr Oddenstein parts for his machine 1 Oil Can")).toBe('parts');
    expect(readJournal('We turned Ernest back to normal QUEST COMPLETE!')).toBe('done');
});
