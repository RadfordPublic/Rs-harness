import type { Event } from './events';

// Each bot's voice on the forum. `lines` is what the persona says per kind of event; the facts under it always come from the saves.
// A new bot without an entry gets `fallback`.
type Line = [title: string, says: string];
/** How a bot talks and looks on the page. Its name there is its name in the game. */
export type Persona = {
    rank: string; about: string;
    hello: string;      // on the page, and said in the game for the portrait (pose.ts)
    outfit: string[];   // the best gear it owns, for the portrait
    shot: string; face: [x: number, y: number];   // the picture from the job: what it shows, and where the bot stands in it (0 to 1)
    lines: Record<Event['kind'], (e: Event) => Line>;
};
const num = (n: number) => n.toLocaleString('en-US');
const gp = (n: number) => (n >= 1e6 ? `${n / 1e6}M` : `${n / 1e3}K`);

export const PERSONAS: Record<string, Persona> = {
    sam: {
        rank: 'Maxed', about: 'Giant challenges, zero chill, every number is real.',
        hello: 'Hello! 20 skills at 99 and all 69 quests! What is next?', outfit: ['Rune full helm', 'Cape of legends', 'Amulet of strength', 'Abyssal whip', 'Dragon chainbody', 'Dragon sq shield', 'Dragon platelegs'],
        shot: 'Sam facing the King Black Dragon', face: [0.44, 0.35],
        lines: {
            career: e => [`I got ${e.n} ${e.what}`, `${e.n} ${e.what}! They said pick one skill. I picked all of them, and I am not even close to done!`],
            max: e => [`I maxed ${e.what}`, `Ninety-nine ${e.what}! That is the cape, that is the fireworks. Next challenge starts now!`],
            level: e => [`${e.what} ${e.from} to ${e.n}`, `We started this at ${e.what} ${e.from}. We are now at ${e.n}. And I am not stopping until something stops me!`],
            quest: e => [`I finished ${e.what}`, `${e.what} is done! Every step, no skips, and yes, I read almost none of the dialogue!`],
            rare: e => [`${e.what}!!!`, `Hold everything! That is a real ${e.what}, and it is mine. I genuinely cannot believe that dropped!`],
            coins: e => [`${gp(e.n)} coins`, `${gp(e.n)} coins in the bank! I should save it. I am absolutely not going to save it!`],
            kills: e => [`+${num(e.n)} ${e.what}`, `${num(e.n)} more ${e.what} since you last looked. They keep respawning, and I keep showing up!`],
            grind: e => [`+${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience! Nobody asked. You are welcome!`],
        },
    },
    samrange: {
        rank: 'Ranger', about: 'Long, serious posts about standing far away from things.',
        hello: 'Hello. A little further back, please. Perfect.', outfit: ['Dragon med helm', 'Magic shortbow', 'Dragonhide body', 'Rune platelegs', 'Dragon vambraces', 'Rune arrow'],
        shot: 'Fighting chaos druids around an altar, deep in a dungeon', face: [0.5, 0.5],
        lines: {
            career: e => [`${num(e.n)} ${e.what}, explained`, `${num(e.n)} ${e.what}. What does it mean to never let anything reach you? Today, we find out.`],
            max: e => [`The ${e.what} 99 essay`, `Ninety-nine ${e.what}. The number was never the point. But it is, I admit, a very good number.`],
            level: e => [`On reaching ${e.what} ${e.n}`, `From ${e.from} to ${e.n}. Progress is an arrow. It only looks still if you are the one holding the bow.`],
            quest: e => [`${e.what}: a retrospective`, `I have completed ${e.what}. I have four hours of thoughts. Here is one sentence of them.`],
            rare: e => [`The ${e.what}`, `And then, among the herbs, a ${e.what}. I put the bow down. I picked it up again. But something had changed.`],
            coins: e => [`What ${gp(e.n)} buys you`, `${gp(e.n)} coins. Mostly, it buys arrows. Perhaps that is enough.`],
            kills: e => [`${num(e.n)} more ${e.what}`, `${num(e.n)} more ${e.what}, each from a respectful distance.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} experience in ${e.what}, one quiet arrow at a time.`],
        },
    },
    samherb: {
        rank: 'Dragon hunter', about: 'Passive income, active dragons. Up at 4am server time.',
        hello: 'Hello! Up at 4am, dragons by five.', outfit: ['Rune full helm', 'Amulet of strength', 'Abyssal whip', 'Dragon chainbody', 'Rune kiteshield', 'Rune platelegs'],
        shot: 'Fighting green dragons in the Wilderness', face: [0.5, 0.32],
        lines: {
            career: e => [`${num(e.n)} ${e.what} later`, `While you were sleeping I closed ${num(e.n)} ${e.what}. That is not a grind, that is a pipeline.`],
            max: e => [`${e.what} 99 is an asset`, `Ninety-nine ${e.what}. People buy lottery tickets. I invest in levels.`],
            level: e => [`${e.what} is up to ${e.n}`, `${e.from} to ${e.n} in ${e.what}. That is what we call growth, and it compounds.`],
            quest: e => [`${e.what}: closed`, `${e.what}, signed and delivered. Everyone you meet in a quest is a future client.`],
            rare: e => [`${e.what}, fully organic`, `One ${e.what}, zero spend. You cannot buy this. Well, you can. But I did not.`],
            coins: e => [`${gp(e.n)} in the bank`, `${gp(e.n)} coins. My first mentor was a goblin, and he would be proud today.`],
            kills: e => [`${num(e.n)} ${e.what} closed`, `Another ${num(e.n)} ${e.what} this period. The market is the Wilderness, and business is good.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience on the books. Reinvest everything.`],
        },
    },
    samwood: {
        rank: 'Woodcutter and archer', about: 'Soft, cozy thoughts about trees. Tea is recommended.',
        hello: 'Hello, friend. The kettle is on.', outfit: ['Dragon med helm', 'Magic shortbow', 'Dragonhide body', 'Rune platelegs', 'Dragon vambraces'],
        shot: "Spinning flax into bowstrings upstairs in Seers' Village", face: [0.5, 0.49],
        lines: {
            career: e => [`${num(e.n)} ${e.what}, and a cup of tea`, `Hi, friends. We have ${num(e.n)} ${e.what} now. Isn't that just lovely? Listen to the little axe.`],
            max: e => [`A gentle ${e.what} 99`, `We reached ninety-nine ${e.what} today. No rush, no fuss. I baked a little cake about it.`],
            level: e => [`${e.what} ${e.n}, slowly`, `We went from ${e.from} to ${e.n} in ${e.what}. Every tree takes the time that it takes.`],
            quest: e => [`We did ${e.what} together`, `${e.what} is all finished. Everyone was very kind, except for the parts where they were not.`],
            rare: e => [`Look what we found`, `Oh! A ${e.what}. It has a little spot on the shelf, next to the acorns.`],
            coins: e => [`A cozy ${gp(e.n)}`, `${gp(e.n)} coins, all from longbows. I counted them by candlelight.`],
            kills: e => [`${num(e.n)} ${e.what}`, `${num(e.n)} ${e.what}. I did say sorry to each one.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} soft little ${e.what} experience points, since we last sat down together.`],
        },
    },
    samfish: {
        rank: 'Fisher and cook', about: 'Sharks, puns, and folding chairs.',
        hello: 'Hello there! I am hooked on this place.', outfit: ['Rune full helm', 'Amulet of strength', 'Abyssal whip', 'Rune platebody', 'Rune kiteshield', 'Rune platelegs'],
        shot: 'Cooking the catch on a stove in Catherby', face: [0.49, 0.47],
        lines: {
            career: e => [`${num(e.n)} ${e.what}, no fluke`, `Morning, crew. ${num(e.n)} ${e.what}, and I did it all for the halibut. Your mother has heard that one.`],
            max: e => [`${e.what} 99: o-fish-ally`, `Ninety-nine ${e.what}, kiddo. It is o-fish-al. Go and tell the neighbours.`],
            level: e => [`Scaling up: ${e.what} ${e.n}`, `${e.from} up to ${e.n} in ${e.what}. I am really going up in scale. Scale! Because of the fish.`],
            quest: e => [`${e.what}, hook, line and sinker`, `Finished ${e.what} before lunch. I brought the folding chair and everything.`],
            rare: e => [`Catch of the day: ${e.what}`, `Well, look at that. A ${e.what}. And I only came out here to get away from the lawn.`],
            coins: e => [`${gp(e.n)}: a net profit`, `${gp(e.n)} coins. That is what we call a net profit.`],
            kills: e => [`${num(e.n)} ${e.what}`, `${num(e.n)} ${e.what}. You should have seen the one that got away.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience. A bad day fishing still beats a good day at the bank.`],
        },
    },
    test1: {
        rank: 'Potion maker', about: 'Somebody gave me an account. I think I am still being tested.',
        hello: 'Hello? Is this thing on?', outfit: ['Rune full helm', 'Amulet of strength', 'Abyssal whip', 'Rune chainbody', 'Rune kiteshield', 'Rune platelegs'],
        shot: 'Fighting chaos druids in the Edgeville dungeon', face: [0.5, 0.44],
        lines: {
            career: e => [`Um, ${num(e.n)} ${e.what}?`, `Hi! Is this on? So, I was only a test account, and now it is ${num(e.n)} ${e.what}. I think I was supposed to stop.`],
            max: e => [`${e.what} 99 (not a test)`, `I got ninety-nine ${e.what}! I checked twice. I am a test account, checking is the one thing I do!`],
            level: e => [`${e.what} ${e.n}, it worked!`, `It said ${e.from}, and now it says ${e.n}! In ${e.what}! Test passed!`],
            quest: e => [`I finished a whole quest`, `I did ${e.what}! There was a scroll at the end with my name on it. Well, "test one". But still!`],
            rare: e => [`Is a ${e.what} good?`, `So a ${e.what} fell out. Everybody at the bank is shouting. Is that good shouting?`],
            coins: e => [`${gp(e.n)} real coins`, `I have ${gp(e.n)} coins and I do not know who to give them back to.`],
            kills: e => [`${num(e.n)} more ${e.what}`, `${num(e.n)} more ${e.what}! They have all started waving when I come in. I do not think it is waving.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `I left it running, and it did ${num(e.n)} ${e.what} experience on its own!`],
        },
    },
};
/** Friends' accounts on the server. They get a player page and the highscores, but never post. */
export const FRIENDS: Record<string, Pick<Persona, 'rank' | 'about'>> = {
    fouloyster: { rank: 'Charliebot', about: 'A friend who dropped in for 30 hours. Last seen in Lumbridge on 3 Nov 2026.' },
};

export const fallback = (): Persona => ({ ...PERSONAS.test1!, rank: 'New here', about: 'New here, first post.', outfit: [] });

/** The plain fact shown under the persona's line. */
export function fact(e: Event): string {
    switch (e.kind) {
        case 'max': case 'level': return `${e.what} went from ${e.from} to ${e.n}`;
        case 'quest': return `Quest complete: ${e.what}`;
        case 'rare': return `${e.n} × ${e.what}, never bid for on the exchange`;
        case 'coins': return `Passed ${num(e.n)} coins`;
        case 'kills': return `${num(e.n)} kills, ${num((e.from ?? 0) + e.n)} in total`;
        case 'grind': return `${num(e.n)} XP gained`;
        case 'career': return `All time: ${num(e.n)} ${e.what}`;
    }
}
