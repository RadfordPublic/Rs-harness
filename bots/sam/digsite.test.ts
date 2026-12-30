import { describe, expect, test } from 'bun:test';
import { router, spot as p } from '../shared/route';
import { AT, readJournal } from './digsite';

describe('Digsite Quest', () => {
    test('the journal decides the step', () => {
        const old = 'I should speak to the Examiner about taking Earth Science Exams. I should take the letter the Examiner has given me to the Curator of the Varrock Museum for his approval. ';
        const dig = `${old}I have passed my third Earth Science exam. I need a find from the site to impress the archeological expert at the Exam Centre. `, shafts = `${dig}I need to investigate the dig shafts. `, lit = `${shafts}I need to ignite the explosive compound and blow up the rocks blocking the way. `, room = `${lit}I should look for an interesting find in the secret room I found, and show it to the archeological expert at the Exam Centre. `;
        expect(['I can start this quest by speaking to the Examiner', old, `${old}I need to study for my first exam.`, `${old}I have passed my first Earth Science exam. I need to study for my second exam.`, dig, shafts, lit, room, `${room}QUEST COMPLETE!`].map(readJournal))
            .toEqual(['start', 'letter', 'exam', 'exam', 'impress', 'blast', 'ignite', 'tablet', 'done']);
    });
    test('everything on the site and in the caves can be walked to', () => {
        const walk = router([], () => true), t = (a: { x: number; z: number }) => p(a.x, a.z), one = p(3370, 9828), two = p(3353, 9818);
        for (const [k, from, to] of [['root', one, AT.root], ['brick', one, AT.brick], ['caveman', two, AT.caveman], ['tablet', p(3370, 9764), AT.tablet], ...Object.entries(AT).filter(([, a]) => a.x > 3300 && a.z < 6000).map(([k, a]) => [k, p(3360, 3400), a] as const)] as const)
            expect([k, walk(from, t(to))?.length]).toEqual([k, 0]);
    }, 120_000);
});
