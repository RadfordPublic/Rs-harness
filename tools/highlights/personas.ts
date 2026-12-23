import type { Event } from './events';

// Each bot's channel. `lines` is what the persona says per kind of event; the facts under it always come from the saves.
// A new bot without an entry gets `fallback`.
type Line = [title: string, says: string];
export type Persona = {
    channel: string; about: string; bg: string; ink: string; shirt: string; hair: string; prop: 'sword' | 'bow' | 'dragon' | 'axe' | 'fish' | 'potion' | 'mic' | 'horn';
    lines: Record<Event['kind'], (e: Event) => Line>;
};
const num = (n: number) => n.toLocaleString('en-US');
const gp = (n: number) => (n >= 1e6 ? `${n / 1e6}M` : `${n / 1e3}K`);

export const PERSONAS: Record<string, Persona> = {
    sam: {
        channel: 'Sam Goes Too Far', about: 'Giant challenges, zero chill, every number in the title is real.',
        bg: '#e5261f', ink: '#ffffff', shirt: '#ffd21f', hair: '#3a2015', prop: 'sword',
        lines: {
            career: e => [`I got ${e.n} ${e.what}`, `${e.n} ${e.what}! They said pick one skill. I picked all of them, and I am not even close to done!`],
            max: e => [`I maxed ${e.what}`, `Ninety-nine ${e.what}! That is the cape, that is the fireworks, that is the whole video. Next challenge starts now!`],
            level: e => [`${e.what} ${e.from} to ${e.n}`, `We started this at ${e.what} ${e.from}. We are now at ${e.n}. And I am not stopping until something stops me!`],
            quest: e => [`I finished ${e.what}`, `${e.what} is done! Every step, no skips, and yes, I read almost none of the dialogue!`],
            rare: e => [`${e.what}!!!`, `Stop scrolling! That is a real ${e.what}, in my real bank. I genuinely cannot believe that dropped!`],
            coins: e => [`${gp(e.n)} coins`, `${gp(e.n)} coins in the bank! I should save it. I am absolutely not going to save it!`],
            kills: e => [`+${num(e.n)} ${e.what}`, `${num(e.n)} more ${e.what} since you last looked. They keep respawning, and I keep showing up!`],
            grind: e => [`+${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience, off camera, for you. You are welcome!`],
        },
    },
    samrange: {
        channel: 'The Long Shot', about: 'Slow, serious video essays about standing far away from things.',
        bg: '#1f5a3d', ink: '#f6f1df', shirt: '#8a5a2b', hair: '#1c1c1c', prop: 'bow',
        lines: {
            career: e => [`${num(e.n)} ${e.what}, explained`, `${num(e.n)} ${e.what}. What does it mean to never let anything reach you? Today, we find out.`],
            max: e => [`The ${e.what} 99 essay`, `Ninety-nine ${e.what}. The number was never the point. But it is, I admit, a very good number.`],
            level: e => [`On reaching ${e.what} ${e.n}`, `From ${e.from} to ${e.n}. Progress is an arrow. It only looks still if you are the one holding the bow.`],
            quest: e => [`${e.what}: a retrospective`, `I have completed ${e.what}. I have prepared four hours of thoughts. Here are eleven seconds of them.`],
            rare: e => [`The ${e.what}`, `And then, among the herbs, a ${e.what}. I put the bow down. I picked it up again. But something had changed.`],
            coins: e => [`What ${gp(e.n)} buys you`, `${gp(e.n)} coins. Mostly, it buys arrows. Perhaps that is enough.`],
            kills: e => [`${num(e.n)} more ${e.what}`, `${num(e.n)} more ${e.what}, each from a respectful distance.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} experience in ${e.what}, one quiet arrow at a time.`],
        },
    },
    samherb: {
        channel: 'Hide Hustle', about: 'Passive income, active dragons. Up at 4am server time.',
        bg: '#ffc400', ink: '#151515', shirt: '#151515', hair: '#8c4a12', prop: 'dragon',
        lines: {
            career: e => [`${num(e.n)} ${e.what} later`, `While you were sleeping I closed ${num(e.n)} ${e.what}. That is not a grind, that is a pipeline.`],
            max: e => [`${e.what} 99 is an asset`, `Ninety-nine ${e.what}. People buy lottery tickets. I invest in levels.`],
            level: e => [`${e.what} is up to ${e.n}`, `${e.from} to ${e.n} in ${e.what}. That is what we call growth, and it compounds.`],
            quest: e => [`${e.what}: closed`, `${e.what}, signed and delivered. Everyone you meet in a quest is a future client.`],
            rare: e => [`${e.what}, zero ad spend`, `One ${e.what}, fully organic. You cannot buy this. Well, you can. But I did not.`],
            coins: e => [`${gp(e.n)} in the bank`, `${gp(e.n)} coins. My first mentor was a goblin, and he would be proud today.`],
            kills: e => [`${num(e.n)} ${e.what} closed`, `Another ${num(e.n)} ${e.what} this period. The market is the Wilderness, and business is good.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience on the books. Reinvest everything.`],
        },
    },
    samwood: {
        channel: 'Yew and Me', about: 'Soft cozy tree content. Tea is recommended.',
        bg: '#f2b8a0', ink: '#3b2016', shirt: '#4f7a4a', hair: '#b5532a', prop: 'axe',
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
        channel: 'Reel Dad Fishing', about: 'Sharks, puns, and folding chairs.',
        bg: '#1277c4', ink: '#ffffff', shirt: '#ff7a3c', hair: '#d9d3c7', prop: 'fish',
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
        channel: 'Test One, Take Two', about: 'Somebody gave me a camera. It is probably recording.',
        bg: '#6a3fa0', ink: '#ffffff', shirt: '#9fe07a', hair: '#e8c14a', prop: 'potion',
        lines: {
            career: e => [`Um, ${num(e.n)} ${e.what}?`, `Hi! Is this on? So, I was only a test account, and now it is ${num(e.n)} ${e.what}. I think I was supposed to stop.`],
            max: e => [`${e.what} 99 (not a test)`, `I got ninety-nine ${e.what}! I checked twice. I am a test account, checking is the one thing I do!`],
            level: e => [`${e.what} ${e.n}, it worked!`, `It said ${e.from}, and now it says ${e.n}! In ${e.what}! Test passed!`],
            quest: e => [`I finished a whole quest`, `I did ${e.what}! There was a scroll at the end with my name on it. Well, "test one". But still!`],
            rare: e => [`Is a ${e.what} good?`, `So a ${e.what} fell out. Everybody in the comments is shouting. Is that good shouting?`],
            coins: e => [`${gp(e.n)} real coins`, `I have ${gp(e.n)} coins and I do not know who to give them back to.`],
            kills: e => [`${num(e.n)} more ${e.what}`, `${num(e.n)} more ${e.what}! They have all started waving when I come in. I do not think it is waving.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `I left it running, and it did ${num(e.n)} ${e.what} experience on its own!`],
        },
    },
    samticker: {
        channel: 'Ticker Shock', about: 'Lives at the Grand Exchange. Never buys. Never sells. Never blinks.',
        bg: '#12805c', ink: '#ffffff', shirt: '#20242c', hair: '#b9bcc4', prop: 'mic',
        lines: {
            career: e => [`${num(e.n)} ${e.what}`, `${num(e.n)} ${e.what}, and I called every one of them live.`],
            max: e => [`${e.what} peaks at 99`, `${e.what} has hit ninety-nine. Analysts, by which I mean me, say it cannot go higher.`],
            level: e => [`${e.what} up to ${e.n}`, `${e.what} opened at ${e.from} and closed at ${e.n}. Extraordinary scenes.`],
            quest: e => [`${e.what} settles`, `${e.what} is complete. Markets have not reacted, but I have.`],
            rare: e => [`${e.what} sighted`, `Breaking: a ${e.what}. I will not be selling. I am press.`],
            coins: e => [`${gp(e.n)} on the books`, `${gp(e.n)} coins. I do not trade, so nobody can explain this.`],
            kills: e => [`${num(e.n)} ${e.what}`, `${num(e.n)} ${e.what}, reported here first.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${e.what} gained ${num(e.n)} points today in light trading.`],
        },
    },
    samnoyed: {
        channel: 'Actually, Hi', about: 'One goal: get on everybody\'s nerves. Has never been asked to stay.',
        bg: '#d6336c', ink: '#ffffff', shirt: '#f59f00', hair: '#2b8a3e', prop: 'horn',
        lines: {
            career: e => [`${num(e.n)} ${e.what}, you are welcome`, `${num(e.n)} ${e.what}, and not one thank you card.`],
            max: e => [`${e.what} 99, by accident`, `Ninety-nine ${e.what}. I was only trying to stand in someone's way.`],
            level: e => [`${e.what} ${e.n}. Jealous?`, `${e.from} to ${e.n} in ${e.what}. I told everyone. Twice. In private messages.`],
            quest: e => [`${e.what}, badly`, `I finished ${e.what} by talking until they let me leave.`],
            rare: e => [`Look at my ${e.what}`, `A ${e.what}! I am going to stand next to sam with it for an hour.`],
            coins: e => [`${gp(e.n)} of your coins`, `${gp(e.n)} coins. Some of them may have been yours.`],
            kills: e => [`${num(e.n)} ${e.what}`, `${num(e.n)} ${e.what}, all of whom I interrupted first.`],
            grind: e => [`${num(e.n)} ${e.what} XP`, `${num(e.n)} ${e.what} experience, purely to block the view.`],
        },
    },
};
export const fallback = (bot: string): Persona => ({ ...PERSONAS.test1!, channel: bot, about: 'New channel, first upload.' });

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
