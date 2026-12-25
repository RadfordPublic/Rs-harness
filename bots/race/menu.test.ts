import { expect, test } from 'bun:test';
import { allowed, clean } from './menu';

test('a racer can only pick jobs it has the level and the toll for', () => {
    const poor = allowed(() => 1, 5), rich = allowed(() => 99, 60);
    expect(poor).toContain('steal from men');
    expect(poor).not.toContain('steal from guards');
    expect(poor).not.toContain('buy kebabs');
    expect(rich).toContain('steal from heroes');
    expect(rich).toContain('buy kebabs');
    expect(allowed(() => 99, 59)).not.toContain('steal from heroes');   // two ships
    expect(clean({ job: 'steal from heroes', reason: 'x', diary: 'y' }, poor)).toBeUndefined();
    expect(clean({ job: 'constructor' }, poor)).toBeUndefined();
    expect(clean({ job: 'fight cows', reason: 'a\u0007b'.repeat(200), diary: null }, poor)).toEqual({ job: 'fight cows', reason: 'ab'.repeat(120), diary: '' });
});
