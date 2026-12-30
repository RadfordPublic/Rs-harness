import { expect, test } from 'bun:test';
import { findLongPath, initPathfinding } from '../../sdk/pathfinding';
import { readJournal, wanted, WALKS } from './eadgars_ruse';

const cook = 'Sanfew asked me to find him some Goutweed. The Troll Cook will tell me how to find goutweed if I bring him a tasty human. ', plan = cook + 'Mad Eadgar has a plan. ', got = plan + 'I got the parrot Eadgar wanted. ', hid = got + 'I hid the parrot under the rack in the Troll prison. ';
const gave = hid + 'Eadgar wants to make a fake human to give the troll cook. I gave Eadgar everything he needed. ', potion = gave + 'I made the Troll potion and gave it to Mad Eadgar. ', back = potion + 'I fetched the parrot back from the Troll prison rack', man = back + " and gave it to Eadgar. I got Eadgar's fake man", meat = man + ' and gave it to the Troll Cook. The Troll Cook told me the key to the storeroom is in a fake bottom in the kitchen drawers. ', open = meat + "I've unlocked the storeroom! ";
const items = hid + 'Eadgar wants to make a fake human to give the Troll Cook. I still need to bring him: ';
test('the journal decides', () => {
    const lines: [string, string][] = [
        ['I can start this quest by speaking to Sanfew', 'start'], ['Sanfew asked me to find him some Goutweed. I need to find out where to get Goutweed - Mad Eadgar may be able to help.', 'cook'], [cook + 'I need to get a tasty human for the Troll Cook. Mad Eadgar may be able to help.', 'eadgar'],
        [plan + 'I need to bring Eadgar a parrot from the Zoo', 'eadgar'], [got + 'I need to hide the parrot somewhere it can hear', 'hide'], [hid + "I should go and find out the rest of Mad Eadgar's plan.", 'eadgar'], [items + 'Some Dirty Clothes', 'items'],
        [gave + 'I need to make a troll truth potion by putting dried, ground troll thistle in a potion of ranarr weed', 'potion'], [gave + 'I made the Troll potion. I should go give it to Mad Eadgar', 'eadgar'], [potion + 'I need to fetch the parrot back from the prison rack', 'rack'],
        [back + '. I should go tell Eadgar.', 'eadgar'], [man + '. I should give the fake man to the Troll cook', 'cook'], [meat + 'I should get the key to the storeroom and unlock it.', 'key'], [open + 'I should sneak in and get some goutweed', 'goutweed'],
        [open + 'I snuck into the storeroom and got some goutweed. I should bring this to Sanfew and collect my reward.', 'sanfew'], [open + 'QUEST COMPLETE!', 'done'],
    ];
    for (const [text, step] of lines) expect([text, readJournal(text)]).toEqual([text, step]);
    expect(() => readJournal('something else')).toThrow();
});
test('the shopping list', () => {
    expect(wanted(cook)).toEqual({ logs: 1, chicken: 5, grain: 10, robe: false });
    expect(wanted(items + 'Logs 5 raw chickens 1 sheaf of grain Some Dirty Clothes')).toEqual({ logs: 1, chicken: 5, grain: 1, robe: true });
    expect(wanted(items + 'Some Dirty Clothes')).toEqual({ logs: 0, chicken: 0, grain: 0, robe: true });
    expect(wanted(gave)).toEqual({ logs: 0, chicken: 0, grain: 0, robe: false });
});
test('every walk has a way', async () => {
    await initPathfinding();
    const bad = Object.entries(WALKS).filter(([, [level, x, z, X, Z]]) => { const e = findLongPath(level, x, z, X, Z, 3000).at(-1); return !e || Math.max(Math.abs(e.x - X), Math.abs(e.z - Z)) > 1; }).map(([name]) => name);
    expect(bad).toEqual([]);
}, 60_000);
