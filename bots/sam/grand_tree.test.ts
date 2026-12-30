import { expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import { plain } from '../shared/quest';
import { readJournal } from './grand_tree';

test('every stage of the real journal is read as its own step', () => {
    // Plays the server's journal script through for each stage.
    const src = readFileSync(new URL('../../server/content/scripts/quests/quest_grandtree/scripts/grandtree_journal.rs2', import.meta.url), 'utf8').split(/\r?\n/);
    const page = (stage: string) => {
        let text = '', depth = 0, only = -1, reached = false;
        for (const line of src) {
            const at = line.match(/if \(%grandtree = \^grandtree_(\w+)\)/);
            if (at && only < 0) { if (at[1] === stage) { reached = true; only = -2; } else only = depth; }
            const said = line.match(/append\(\$x, "(.*)"\)/);
            if (said && only < 0) text += ` ${said[1]}`;
            depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
            if (only === -2 && depth === 0) break;
            if (only >= 0 && depth <= only) only = -1;
        }
        expect(reached).toBe(true);
        return plain(text);
    };
    for (const [stage, step] of [
        ['not_started', 'start'], ['started', 'hazelmere'], ['spoken_hazelmere', 'message'], ['relayed_message_narnode', 'glough'], ['spoken_glough', 'king'], ['found_prisoner', 'charlie'], ['spoken_prisoner', 'search'],
        ['found_journal', 'accuse'], ['released_prison', 'shipyard'], ['obtained_lumber_order', 'invoice'], ['clue_charlie', 'key'], ['found_invasion_plans', 'plans'], ['given_twigs', 'twigs'], ['unlocked_trapdoor', 'demon'],
        ['defeated_black_demon', 'caves'], ['searching_daconia', 'rock'],
    ] as const) expect([stage, readJournal(page(stage))]).toEqual([stage, step]);
    expect(readJournal('Daconia rocks and the Grand Tree is safe. QUEST COMPLETE!')).toBe('done');
});
