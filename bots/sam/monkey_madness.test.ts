import { describe, expect, test } from 'bun:test';
import { router, spot as p, walkable } from '../shared/route';
import { AT, ITEM, heard, inCell, inVillage, nextStep, subjects } from './monkey_madness';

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
    test('Daero is asked about each subject once', () => {
        const [ask, back, leave] = subjects(), menu = ['Talk about the journey...', 'Talk about the 10th squad...', 'Talk about Caranock...', 'Leave...'];
        const pick = () => menu.find(o => ask!.test(o) || leave!.test(o));
        expect([pick(), pick(), pick(), pick()]).toEqual(menu);
        expect(back!.test('Return to previous menu')).toBe(true);
        expect(ask!.test("I'm not so sure about Caranock...")).toBe(false);
    });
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
