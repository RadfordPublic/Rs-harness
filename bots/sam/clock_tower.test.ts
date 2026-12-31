import { describe, expect, test } from 'bun:test';
import { router, spot as p } from '../shared/route';
import { AT, COGS, readJournal } from './clock_tower';

describe('Clock Tower', () => {
    test('the journal names the next cog', () => {
        const old = 'I spoke to Brother Kojo at the Clock Tower South of Argougne and agreed to help him repair the clock. ';
        expect(readJournal('I can start this quest by talking to Brother Kojo at the Clock Tower')).toBe('start');
        expect(readJournal(`${old}I have successfully placed the Blue Cog on its spindle I haven't placed the Black Cog on its spindle yet I haven't placed the White Cog on its spindle yet`)).toBe('black');
        expect(readJournal(`${old}I have placed all four cogs successfully on the spindles. I should speak to Brother Kojo and claim my reward`)).toBe('reward');
        expect(readJournal(`${old}Brother Kojo was grateful for all my help and rewarded me. QUEST COMPLETE!`)).toBe('done');
    });
    test('the walks between ladder, cogs and spindles are open', () => {
        const walk = router([], () => true), t = (a: { x: number; z: number }) => p(a.x, a.z), foot = p(2566, 9641);
        for (const [what, a, b] of [['red', foot, t(COGS.red.at)], ['black', foot, t(COGS.black.at)], ['black spindle', foot, t(COGS.black.to)], ['blue tunnel', p(2621, 9660), t(AT.blueWall)], ['blue', p(2575, 9631), t(COGS.blue.at)], ['poison', foot, t(AT.poison)], ['lever', foot, t(AT.lever)], ['red spindle', t(AT.stairs), t(COGS.red.to)]] as const)
            expect([what, walk(a, b)?.length]).toEqual([what, 0]);
    }, 60_000);
});
