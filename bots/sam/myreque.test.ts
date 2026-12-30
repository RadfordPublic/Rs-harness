import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { quizAnswer, readJournal, WALKS } from './myreque';

test('the journal decides', () => {
    for (const [line, step] of [["I can start this quest by talking to a stranger", 'start'], ["Vanstrom Klause asked me to take some weapons to a group called 'The Myreque'. The weapons I need to collect are: 1 x Steel longsword", 'boatman'],
        ["I have all the weapons Vanstrom asked me to get.", 'boatman'], ["I have all the weapons Vanstrom asked. I've persuaded the boatman to help me find the Myreque. He won't lend the boat unless I can defend against Ghasts.", 'boatman'],
        ["The boatman won't take me to the Myreque but I can use his boat.", 'boat'], ["I borrowed the boat and travelled to the 'Hollows'", 'bridge'], ["A guard named Curpile asked me to answer some questions before", 'quiz'],
        ["I need to find the entrance to the Myreque's hideout.", 'hideout'], ["I need to look for the members of the Myreque now.", 'members'], ["Veliaf is busy, he's asked me to introduce myself to the\nother members of the Myreque. I need to talk to : Sani Piliu", 'members'],
        ["I've introduced myself to all the members now\nperhaps I should talk to Veliaf again.", 'weapons'], ["I should try talking to Veliaf in a few minutes when he's less busy.", 'weapons'], ["I have to try and kill the hell hound to save the Myreque.", 'hound'],
        ["I was tricked by Vanstrom, he was a vampire after all!\nMaybe someone can show me the way out of here?", 'ask'], ["I talked to Veliaf, he says I can get into the basement of the Inn through a secret wall.", 'leave'], ["I should try to find a way up to the surface from the basement of the Inn.", 'leave'],
        ["I climbed out of the basement of the Inn to find myself in", 'stranger'], ["Perhaps in the future, I can offer help to the Myreque? QUEST COMPLETE!", 'done']]) expect(readJournal(line!)).toBe(step as any);
    expect(() => readJournal('something else')).toThrow();
});
test('each question of the guard gets its own answer', () => {
    const pick = (question: string, options: string[]) => options.filter(o => quizAnswer(question, o));
    const people = ['Sani Piliu', 'Ivan Strom', 'Veliaf Hurtz', 'Radigad Ponfit', "Don't know!"];
    expect(pick('Who is the youngest member of the Myreque?', people)).toEqual(['Ivan Strom']);
    expect(pick('Name the only female member of the Myreque.', ['Sani Piliu', 'Santi Peliou', 'Sani Peridou'])).toEqual(['Sani Piliu']);
    expect(pick('Who is the leader of the Myreque?', people)).toEqual(['Veliaf Hurtz']);
    expect(pick('Who was previously a scholar?', ['Sani Piliu', 'Polmafi Ferdygris'])).toEqual(['Polmafi Ferdygris']);
    expect(pick("What is the boatman's name?", ['Geof Paddleman', 'Cyreg Paddlebone', 'Gyrec Paddlehorn', 'Cyreg Paddlehorn'])).toEqual(['Cyreg Paddlehorn']);
    expect(pick('What family is rumoured to rule Morytania.', ['Drunken', 'Drakan', 'Draynor'])).toEqual(['Drakan']);
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 12000).at(-1); return !(x === X && z === Z) && (!e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1); }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
