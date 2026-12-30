import { expect, test } from 'bun:test';
import { readJournal } from './arrav';

test('the journal says which step comes next, in either gang', () => {
    const lines: [string, string][] = [
        ["I can start this quest by speaking to Reldo in Varrock's Palace Library, or by speaking to the Tramp", 'start'], ['Reldo says there is a quest hidden in one of the books in his library somewhere.', 'read'], ['I should ask Reldo in the Varrock palace library if he knows', 'reldo'],
        ['knows about the Phoenix Gang. I should speak to him next.', 'baraek'], ['disguising themselves as the VTAM Corporation. I should find them and join.', 'straven'],
        ['He offered to let me join the Gang in return for killing Jonny the Beard and', 'jonny'], ['offered to let me join the Gang in return for killing Jonny. gave this Report to Straven and he allowed me to join the Phoenix Gang.', 'shield'],
        ['He directed me to speak to Katrine in the gang HQ.', 'katrine'], ['He directed me to speak to Katrine in the Gang Headquarters. She offered to let me join the gang in return for stealing two Phoenix Crossbows', 'crossbows'],
        ['She offered to let me join the gang in return for stealing two. I gave them to Katrine and she allowed me to join the Black Arm Gang.', 'shield'], ['QUEST COMPLETE!', 'done'],
    ];
    for (const [line, step] of lines) expect(readJournal(line)).toBe(step as never);
});
