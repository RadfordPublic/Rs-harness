import { describe, expect, test } from 'bun:test';
import { router, spot as p, walkable } from '../shared/route';
import { AT, ITEM, ROUND, besideTrapdoor, heard, inCell, inVillage, nextStep, elderStop, roundStop, subjects } from './monkey_madness';

const with_ = (...ids: number[]) => (id: number) => ids.includes(id);
describe('Monkey Madness', () => {
    test('the journal decides chapters one and three', () => {
        const none = with_(), ch1 = 'Chapter 1: King Narnode Shareen: Narnode has asked if I would find out if the 10th squad ever reached the shipyard. ';
        expect(nextStep('To start this quest I need to speak to King Narnode Shareen.', none)).toBe('start');
        expect(nextStep(`${ch1}I have agreed to investigate the Karamjan shipyard.`, none)).toBe('shipyard');
        expect(nextStep(`${ch1}I have investigated the Karamjan shipyard. I should report back to King Narnode.`, none)).toBe('report');
        expect(nextStep(`${ch1}I have reported back to King Narnode. I must take the orders to the new High Tree Guardian, Daero.`, none)).toBe('orders');
        const hangar = `${ch1}I have given Narnode's orders to Daero. I have been taken to the Underground Military Glider Hangar.`;
        expect(nextStep(`${hangar} I cannot go on the mission until reinitialisation has been completed.`, none)).toBe('panel');
        expect(nextStep(`${hangar} I have completed reinitialisation.`, none)).toBe('fly');
        const ch3 = 'Chapter 2: I have made contact. Chapter 3: ';
        expect(nextStep(`${ch3}I must disguise myself as a Karamjan monkey.`, none)).toBe('audience');
        expect(nextStep(`${ch3}I have been asked to rescue one of the Karamjan type of monkey from the zoo in Ardougne.`, none)).toBe('zoo');
        expect(nextStep(`${ch3}I appear to have earnt Awowogei's favour.`, none)).toBe('sigil');
        expect(nextStep(`${ch3}I appear to have earnt Awowogei's favour. Garkor has given me a sigil which identifies me with the squad.`, none)).toBe('battle');
        expect(nextStep(`${ch3}I must now report to King Narnode.`, none)).toBe('king');
    });
    test('what he owns decides chapter two', () => {
        const met = 'Chapter 2: I must see the squad mage, Zooknock, about obtaining a monkey disguise.';
        expect(nextStep('Chapter 2:', with_())).toBe('garkor');
        const chain: [number[], string][] = [[[], 'warehouse'], [[ITEM.dentures], 'warehouse'], [[ITEM.dentures, ITEM.mould], 'bones'], [[ITEM.dentures, ITEM.mould, ITEM.bones], 'bar'], [[ITEM.bar, ITEM.mould], 'amulet'], [[ITEM.unstrung, ITEM.mould], 'string'], [[ITEM.amulet, ITEM.mould], 'talisman'], [[ITEM.amulet, ITEM.talisman], 'greegree']];
        for (const [ids, step] of chain) expect(nextStep(met, with_(...ids))).toBe(step as never);
    });
    test('Daero is asked about each subject, more than once if need be', () => {
        const [ask, back, leave] = subjects(), menu = ['Talk about the journey...', 'Talk about the 10th squad...', 'Talk about Caranock...', 'Leave...'];
        const pick = () => menu.find(o => ask!.test(o) || leave!.test(o));
        expect(Array.from({ length: 10 }, pick)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3].map(i => menu[i]!));
        expect(back!.test('Return to previous menu')).toBe(true);
        expect(ask!.test("I'm not so sure about Caranock...")).toBe(false);
    });
    test('the way round to Garkor stays clear of the elder guards', () => {
        const clear = router([], s => ![[2798, 2760], [2801, 2757]].some(([x, z]) => s.x >= x! - 1 && s.x <= x! + 2 && s.z >= z! - 1 && s.z <= z! + 2));
        const stops = [{ x: 2771, z: 2797 }, ...ROUND];
        for (let i = 1; i < stops.length; i++) expect([i, clear(p(stops[i - 1]!.x, stops[i - 1]!.z), p(stops[i]!.x, stops[i]!.z))?.length, roundStop(stops[i - 1]!)]).toEqual([i, 0, stops[i]!]);
        const east = elderStop(AT.garkor), south = elderStop(AT.gate);
        for (const [a, b] of [[AT.garkor, east], [east, elderStop(east)], [south, elderStop(south)]] as const) expect(clear(p(a.x, a.z), p(b.x, b.z))?.length).toBe(0);
        // Walks end up to a tile short, and that has to count as having been there.
        for (const [next, all] of [[elderStop, [east, south]], [roundStop, ROUND.slice(0, -1)]] as const) for (const s of all) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1])
            expect([s, dx, dz, next({ x: s.x + dx, z: s.z + dz }) === s]).toEqual([s, dx, dz, false]);
    }, 60_000);
    test('he goes round the trapdoor guards, and waits when they close it off', () => {
        const stood = [{ x: 2805, z: 2784 }, { x: 2804, z: 2786 }, { x: 2807, z: 2788 }];
        const way = besideTrapdoor({ x: 2803, z: 2783 }, stood)!;
        expect(way[0]).toEqual(p(2803, 2782));
        expect(way.some(s => stood.some(g => s.x >= g.x - 1 && s.x <= g.x && s.z >= g.z - 1 && s.z <= g.z))).toBe(false);
        expect(besideTrapdoor(AT.trapdoor, [{ x: 2804, z: 2786 }, { x: 2806, z: 2784 }, { x: 2806, z: 2787 }])!.length).toBeLessThan(14);   // the guards at their posts
        expect(besideTrapdoor({ x: 2806, z: 2785 }, stood)).toEqual([]);
        expect(besideTrapdoor({ x: 2803, z: 2783 }, [{ x: 2807, z: 2785 }, { x: 2808, z: 2786 }])).toBe(null);
    }, 60_000);
    test('the ways he walks are open', () => {
        const all = router([], () => true), ways: [keyof typeof AT, keyof typeof AT][] = [['landing', 'dungeon'], ['landing', 'gate'], ['landing', 'ravine'], ['garkor', 'child'], ['garkor', 'trapdoor'], ['garkor', 'elder'], ['elder', 'towerWest']];
        for (const [a, b] of ways) expect([a, b, all(p(AT[a].x, AT[a].z), p(AT[b].x, AT[b].z))?.length]).toEqual([a, b, 0]);
        for (const k of ['corner', 'dentures', 'child', 'garkor', 'throne'] as const) expect([k, walkable(p(AT[k].x, AT[k].z))]).toEqual([k, true]);
    }, 60_000);
    test('places are told apart, and his way through the warehouse stays off the creaking floor', () => {
        expect([AT.landing, AT.ravine, AT.gate].map(inVillage)).toEqual([false, false, false]);
        expect([AT.garkor, AT.elder, AT.child, AT.throne].map(inVillage)).toEqual([true, true, true, true]);
        expect(inCell({ x: 2772, z: 2793 })).toBe(true); expect(inCell({ x: 2771, z: 2796 })).toBe(false);
        expect([{ x: 2764, z: 2764 }, AT.corner, AT.dentures].map(heard)).toEqual([false, false, false]);
    });
});
