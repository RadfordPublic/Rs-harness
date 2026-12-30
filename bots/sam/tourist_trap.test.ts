import { expect, test } from 'bun:test';
import { readJournal } from './tourist_trap';
import { inDesert } from '../shared/lib';

test('the furthest open line of the journal decides', () => {
    let struck = '';
    for (const [open, step, after] of [
        ['I can start this quest by speaking to Irena', 'start', ''], ['I need to head into the desert and search for Ana', 'captain', 'I found some suspicious guards in the desert,'], ['I have a feeling Ana must be around here somewhere...', 'captain', "I've killed the Mercenary Captain, I found a metal key on his body."],
        ['I believe that Ana may be inside a desert mining camp. I should try to find a way inside.', 'enter', 'The key allowed me to gain access to the desert mining camp.'], ['I should look around this desert mining camp and see if I can find Ana.', 'slave', "I've found a slave who says he's going to escape."],
        ['I should try to undo the locks on the slave', 'slave', 'I managed to pick the locks on the slaves chains.'], ['I need to trade my desert robes for the used slaves clothes.', 'slave', "I've managed to swap the desert robes for slave robes."], ['I think I should head into the mine and look for Ana.', 'mine', "I've managed to into the underground mine area"],
        ['I think I should head deeper into the mine and look for Ana.', 'guard', 'I was sure I had to get deeper into the mines.'], ["I need to get the mine guard a 'Tenti' pineapple somehow.", 'shabim', ''], ["I need to get the mine guard a 'Tenti' pineapple somehow. Al Shabim will give me a 'Tenti' pineapple if I can steal the plans", 'plans', 'I managed to distract captain Siad and have stolen the plans.'],
        ["I need to get the mine guard a 'Tenti' pineapple somehow. Al Shabim will give me a 'Tenti' pineapple if I can steal the plans", 'showPlans', ''], ['if I make him a prototype of the new secret throwing weapon.', 'tip', ''], ["if I make him a prototype I've made the prototype dart tip, I should now add feathers to it.", 'dart', ''],
        ["if I make him a prototype I've made a prototype dart , I should now take it to Al Shabim.", 'shabim', ''], ['Now I have a pineapple, I should take it to the guard.', 'pineapple', 'they gave me a pineapple which I used to bribe the mine guard'], ['I am sure Ana is down here somewhere...', 'smuggle', ''], ['I have to find some way of getting Ana out of here...', 'smuggle', 'I found Ana'],
        ['I need to get Ana (and her barrel) out of this mine camp!', 'smuggle', ''], ['I should talk to Irena at the shantay pass for my reward.', 'reward', ''], ['QUEST COMPLETE!', 'done', ''],
    ] as const) { expect([open, readJournal(`${struck} ${open}`)]).toEqual([open, step]); struck += ` ${after}`; }
    expect(() => readJournal('something else')).toThrow();
});

test("Al Shabim's camp and the corner beside the pass are desert, Shantay's side is not", () => {
    for (const [x, z, want] of [[3171, 3026, true], [3306, 3117, true], [3304, 3114, true], [3304, 3117, false], [3304, 3121, false], [3222, 3218, false]] as const) expect([x, z, inDesert({ x, z })]).toEqual([x, z, want]);
});
