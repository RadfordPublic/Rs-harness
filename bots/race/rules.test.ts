import { expect, test } from 'bun:test';
import { excerpt } from './lookup';
import { bankCoins, bestTurn, clean, refuse } from './rules';

test('a script can only touch the game', () => {
    expect(refuse("const t = sdk.findNearbyLoc(/^tree$/i); if (t) await bot.chopTree(t); console.log('ok');")).toBeUndefined();
    for (const c of ["await import('fs')", 'process.exit()', "await fetch('http://x')", "(async()=>{}).constructor('x')()", "await sdk.say('::item coins')", "Bun.file('x')"]) expect(refuse(c)).toContain('not allowed');
    expect(refuse('for (')).toContain('syntax error');
});

test('answers are trimmed to size', () => {
    expect(clean({ job: 'a\nb', reason: 'x'.repeat(999), notes: null, code: ' ok ', minutes: 999 })).toEqual({ job: 'a b', reason: 'x'.repeat(300), notes: '', code: 'ok', minutes: 20 });
    expect(clean({ job: 'no code' })).toBeUndefined();
});

test('a closing bank does not wipe the savings', () => {
    const open = bankCoins([{ name: 'Coins', count: 900 }], 100);
    expect(open).toEqual({ banked: 900, total: 1000 });
    expect(bankCoins([], 100, open)?.banked).toBe(900);    // closing
    expect(bankCoins([], 0, open)?.banked).toBe(1000);     // deposited, then closed at once
    expect(bankCoins([], 1000, open)?.banked).toBe(0);     // really emptied
    expect(bankCoins([], 100)).toBeUndefined();            // nothing seen yet
    expect(bankCoins([{ name: 'Coal', count: 5 }], 100)?.banked).toBe(0);
});

test('out of turns, it repeats a real run and not a quick sale', () => {
    const t = (result: string, code = 'x') => ({ code, result });
    expect(bestTurn([t('earned 664 gp in 1 min'), t('earned 3727 gp in 59 min, Mining 91 to 97'), t('lost 9000 gp in 5 min'), t('earned 9999 gp in 60 min', '')])?.result).toContain('3727');
    expect(bestTurn([t('earned 0 gp in 1 min')])).toBeUndefined();
});

test('a search shows the part of a long guide that matches', () => {
    const page = `# Fishing\n${'some fishing advice\n'.repeat(200)}| Draynor | shrimp |\n${'more fishing advice\n'.repeat(200)}`;
    const found = excerpt(page, ['shrimp', 'fishing']);
    expect(found).toContain('| Draynor | shrimp |');
    expect(found.length).toBeLessThan(3000);
    expect(excerpt('short page', ['x'])).toBe('short page');
});
