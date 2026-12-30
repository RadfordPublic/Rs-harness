import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, WALKS } from './chompy';

test('the journal decides', () => {
    let t = "I found an ogre named Rantz near a cave just East of the Ogre City. When I spoke to him he seemed obsessed with using things called 'stabbers' to hunt 'Chompy Birds'. ";
    const see = (line: string) => readJournal(t + line);
    expect(readJournal('I can start this quest by speaking to the ogre Rantz')).toBe('start');
    expect(see("I agreed to get Rants some 'stabbers'")).toBe('arrows');
    t += "It turned out that 'stabbers' are a kind of specially made ogre arrow that are quite sturdily constructed. I brought Rantz some so that he could catch 'chompy'. ";
    expect(see("Rantz says I need to get some 'fatsy toadies' to make the chompy come.")).toBe('ask');
    t += "Rantz told me 'fatsy toadies' grow fat on swamp gas... ";
    expect(see("I need to bring Rantz a 'fatsy toady' to catch chompy.")).toBe('toad');
    t += "I managed to trap some 'fatsy toadies' by using some gas filled ogre bellows. I took the 'fatsy toady' to Rantz. ";
    expect(see('I should drop a toad in the spot Rantz showed to me')).toBe('bait');
    t += 'I dropped a fatsy toady on the spot Rantz showed me. ';
    expect(see('I should see how Rantz catches a Chompy Bird.')).toBe('watch');
    expect(see("Rantz doesn't seem to be a very good shot... maybe I should try to shoot a chompy for him?")).toBe('bow');
    t += "Rantz doesn't seem to be a very good shot... maybe I should try to shoot a chompy for him? ";
    expect(see('Rantz has lent me an Ogre bow so I can kill a chompy bird.')).toBe('hunt');
    t += "Rantz taught me how to use bloated swamp toads to lure Chompy Birds and hunt them. I've killed a chompy bird! ";
    expect(see("Rantz stands no chance of shooting a chompy bird - he'll starve to death if I don't help him.")).toBe('hunt');
    expect(see("Rantz stands no chance of shooting a chompy bird - he'll starve to death if I don't help him. I should take this raw chompy to Rantz.")).toBe('show');
    t += 'I showed Rantz the chompy. He seemed quite impressed. That cheeky ogre Rantz has asked me to cook the chompy for him and his kids, and they want it seasoning as well!';
    expect(see('')).toBe('cook');
    expect(see(" I've cooked the chompy for that cheeky ogre and his kids, I'd better take it to them before they starve!")).toBe('serve');
    expect(() => readJournal('something else')).toThrow();
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 8000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
