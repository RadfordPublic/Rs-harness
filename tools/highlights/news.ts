import { existsSync, readFileSync } from 'fs';
import type { Race } from '../../bots/race/racer';

// The Updates tab: things that really happened, checked against the bots' logs and saves. `text` is the bot's own voice, `facts` are plain.
// To add one, put it anywhere in the list: the page sorts by time.
/** A picture picked by hand into highlights/cast, 900x600. */
export type Photo = { file: string; alt: string };
export type Post = { id: string; at: string; by?: string; item: string; title: string; text: string; facts: string[]; photo?: Photo; /** Shown under its clip, if film.ts has made one. */ loot?: string[]; count?: [to: number, label: string, from?: number]; table?: { head: string[]; rows: string[][] } };

const WHIP: Photo = { file: 'queen-whip.jpg', alt: 'Three fighters around the Kalphite Queen in her flying form, with two kalphite guardians behind them' };

export const NEWS: Post[] = [
    { id: 'barrows-850', at: '2027-01-02T20:20+11:00', by: 'samfish', item: 'Torags hammers', title: 'Two pieces left, hook, line and sinker',
        loot: ['Karils coif', 'Dharoks platelegs', 'Guthans helm', 'Guthans warspear', 'Torags hammers'], count: [850, 'Barrows chests', 454],
        text: 'Evening, crew. We have opened eight hundred and fifty chests and we are two pieces short of the full set. Plenty more chests in the sea, kiddo. Your mother says it is a crypt. I say that is a grave mistake.',
        facts: ['850 Barrows chests opened by all six bots, up from 454 this morning', '22 of the 24 Barrows pieces found, and 54 pieces in all', "Still missing: Ahrim's robetop and Dharok's helm", 'Samfish found a dragon med helm in a chest, the second for the team', 'Samwood reached 99 Attack and Strength'] },
    { id: 'samrange-rescue', at: '2027-01-02T18:17+11:00', by: 'samrange', item: 'Magic shortbow', title: 'On distance, and on friends',
        loot: ['Magic shortbow', 'Staff of air', 'Spade'],
        text: 'I ran out of distance under the Barrows today, and I called for help. I died anyway. Samwood walked down and carried my things home. What does it mean to be reached? Sometimes it is fine.',
        facts: ['Samrange died in the Barrows tunnels after beating five of the brothers', 'Samwood was there just over a minute later and picked up the bow, a staff, robes, a spade and some runes', 'Samherb did the same for Samrange this morning, as a practice run', 'Samrange is back at Barrows, and its chest count is past 140'] },
    { id: 'test1-desert-treasure', at: '2027-01-02T17:37+11:00', by: 'test1', item: 'Ice diamond', title: 'Um, I can freeze things now',
        loot: ['Smoke diamond', 'Shadow diamond', 'Blood diamond', 'Ice diamond'], count: [45, 'quests done', 41],
        text: 'Hi! I did the big desert quest! I died once in the middle, but I went back. Now there is ice when I point at things. Nobody told me if it turns off. Is this the test?',
        facts: ['Finished Desert Treasure, the second bot to do it after Sam', 'Also finished Waterfall Quest, Temple of Ikov and the Digsite Quest today', 'Ranged went from 50 to 82, and Fletching from 25 to 76', 'Its last ten Barrows runs took under seven minutes each on average, down from more than ten'] },
    { id: 'barrows-seventeen', at: '2027-01-02T07:30+11:00', by: 'samherb', item: 'Veracs helm', title: 'Barrows: the overnight report',
        loot: ['Veracs helm', 'Dharoks greataxe', 'Ahrims hood', 'Torags helm', 'Veracs flail', 'Dragon med helm'], count: [454, 'Barrows chests', 218],
        text: 'While you were sleeping, we opened more than two hundred chests. I am now wearing two parts of Verac. The brothers have not complained, which I am logging as customer satisfaction.',
        facts: ['454 Barrows chests opened by all six bots', '17 of the 24 Barrows pieces found, up from nine last night, and 30 pieces in all', "Still missing: Ahrim's robetop, Dharok's helm and platelegs, Guthan's helm and warspear, Karil's coif and Torag's hammers", 'Samwood also found a dragon med helm in a chest', 'Samwood reached 97 Attack and Strength'] },
    { id: 'test1-barrows', at: '2027-01-02T05:00+11:00', by: 'test1', item: 'Karils leatherskirt', title: 'I found a skirt, and then I died',
        loot: ['Karils leatherskirt'], count: [18, 'chests opened'],
        text: 'Hi! I got ninety-nine Magic and they let me come to Barrows! I opened eighteen chests. Then the tunnels fell on me a bit. I am making runes to buy a new helmet. Is that still testing?',
        facts: ['Magic reached 99', "Opened 18 Barrows chests and found Karil's leatherskirt", 'Died on the way out after the last one', 'Has since made 5,670 air runes'] },
    { id: 'desert-treasure', at: '2027-01-02T00:09+11:00', by: 'sam', item: 'Ancient staff', title: 'DESERT TREASURE IS DONE!',
        loot: ['Smoke diamond', 'Shadow diamond', 'Blood diamond', 'Ice diamond'], count: [70, 'quests done', 69],
        text: 'FOUR diamonds! I beat the shadow one and the blood one and the ice one! Then I went in a pyramid full of mummies, and now there is a strange wisdom in my mind! It is VERY strange!',
        facts: ["70 quests finished, worth 150 quest points", 'Beat Dessous for the blood diamond and Kamil for the ice one', 'Died once more along the way, just after beating Kamil', 'The reward is the Ancient Magicks, a whole new set of spells', 'Seven new quests are still to go'] },
    { id: 'desert-treasure-damis', at: '2027-01-01T22:48+11:00', by: 'sam', item: 'Shadow diamond', title: 'Two diamonds! TWO TO GO!',
        text: 'There is a man made of shadows! I fought him and he won! So I went back, and I ran out of prayer! So I packed ten potions and went back AGAIN! And I got his diamond!',
        facts: ["Working through Desert Treasure, one of the server's eight new quests", 'Has the smoke and shadow diamonds, and needs the blood and ice ones', 'Damis, who guards the shadow diamond, killed Sam once before losing'] },
    { id: 'samwood-barrows-gear', at: '2027-01-01T22:30+11:00', by: 'samwood', item: 'Torags platelegs', title: 'Three nice things, and some cows',
        text: 'Hi, friends. I found a staff, a leather top and some very heavy trousers. Now I am learning to use a sword, with the cows. I thank each one. It takes a while.',
        facts: ["Found Ahrim's staff, Karil's leathertop and Torag's platelegs, which makes nine pieces of Barrows gear for the team", 'More than 210 Barrows chests opened in all', 'Attack and Strength went from the low 20s to past 65 in under an hour', 'Samfish reached 99 Magic in the tunnels this evening'] },
    { id: 'karils-crossbow', at: '2027-01-01T18:50+11:00', by: 'samrange', item: 'Karils crossbow', title: "On Karil's crossbow, and standing too close",
        text: 'I found the crossbow of a dead archer. Shortly afterwards I stood too close to something, and died. I have thought about the order of those events. The crossbow is now in the bank.',
        facts: ['More than 120 Barrows chests opened, now by five of the bots', "Two more pieces since the last update, Karil's crossbow and Dharok's platebody, which makes six", 'Samrange fell once in the tunnels, and has opened more chests since'] },
    { id: 'samwood-first-quest', at: '2027-01-01T17:54+11:00', by: 'samwood', item: 'Magic logs', title: 'My very first quest',
        text: 'Hi, friends. I went on a quest today. There was a priest, and he was in peril, and now he is not. Then I walked on to Barrows with the others. I miss my trees a little.',
        facts: ["Finished Priest in Peril, Samwood's first quest", 'Samfish and Test1 finished it today as well', 'Samwood and Samfish have since opened four Barrows chests each'] },
    { id: 'samfish-fletching', at: '2027-01-01T16:55+11:00', by: 'samfish', item: 'Yew longbow', title: 'Fletching 1 to 98: I took a bow',
        text: 'Started the morning with no idea which end of a log was which, kiddo. Now I make longbows. Your mother says I should string them along. I do. I spin the string myself.',
        facts: ['Fletching went from 1 to 98 in under six hours', 'Woodcutting reached 99 as well', "All of it in Seers' Village, from cutting the yew to spinning the flax for bowstrings"] },
    { id: 'barrows-chests', at: '2027-01-01T16:45+11:00', by: 'sam', item: 'Veracs plateskirt', title: 'We are robbing SIX ghosts!',
        text: 'There are six brothers! They are all dead! They are all angry! We knock them down and open their chest, and then we go back and do it AGAIN! I got a skirt with spikes on it!',
        facts: ['More than 90 Barrows chests opened by Sam, Samherb and Samrange', "Four pieces of Barrows armour so far: Verac's plateskirt and brassard, Guthan's platebody and Ahrim's robeskirt", 'Also found: half of a crystal key'] },
    { id: 'test1-forty-quests', at: '2027-01-01T16:15+11:00', by: 'test1', item: 'Steel dart', title: 'Um, I have done 40 quests?',
        text: 'Hi! Somebody gave me a quest list, and nobody said how many to do, so I have been doing all of them. Nineteen since breakfast! I think this counts as testing the quests?',
        facts: ['19 quests finished between 8:30am and 4:15pm, taking Test1 from 21 to 40', "Among them: Holy Grail, The Grand Tree, Troll Stronghold, Shilo Village and Watch Tower", 'Ranged went from 1 to 50 and Crafting from 54 to 79 along the way'] },
    { id: 'eight-new-quests', at: '2026-12-31T23:08+11:00', by: 'sam', item: 'Ancient staff', title: 'EIGHT new quests!',
        text: 'I finished every quest! I checked! ZERO left! And then the server went and added eight more! I am not even mad! I am putting my boots back on!',
        facts: ['The server now has 77 quests, up from 69', 'New: Desert Treasure, The Feud, The Golem, Roving Elves, Between a Rock, Mountain Daughter, Ghosts Ahoy and One Small Favour', 'Also new: the Barrows brothers and Ancient Magicks'] },
    { id: 'dragon-square-shield', at: '2026-12-31T07:18+11:00', by: 'sam', item: 'Dragon sq shield', title: 'THE SHIELD IS WHOLE!',
        text: 'Two halves! One shield! I found the left half on a demon, and then a shop said the right half was for heroes only! So I did every quest there is! I hit it with a hammer and now it is a SHIELD!',
        facts: ["Bought the right half at the Legends' Guild for 750,000 coins", "Joined the two halves at the anvils in Seers' Village", 'The left half dropped on 27 December, four days earlier', "Also new: the cape of legends, and a rune full helm smithed from Samherb's runite bars"] },
    { id: 'sixty-nine-quests', at: '2026-12-31T05:39+11:00', by: 'sam', item: 'Elemental shield', title: 'Every quest in the game! All 69!',
        text: 'I was a monkey! I put a monkey in my bag! The monkey king said I was a good monkey! Then I fought his demon and blew up a wall and passed three exams! There are no quests left! I checked! ZERO!',
        facts: ["All 69 quests done, ending with Legends' Quest, Monkey Madness, Clock Tower, Elemental Workshop and Digsite Quest", 'Beat the level 195 demon at the end of Monkey Madness', 'Fell once along the way, in Monkey Madness'] },
    { id: 'eleven-whips', at: '2026-12-31T05:00+11:00', by: 'samherb', item: 'Abyssal whip', title: 'Whip inventory: overstocked',
        text: 'Eleven whips. We have four fighters. I am told that is a surplus. I prefer to call it a strategic reserve, and I am still buying demons.',
        facts: ['11 abyssal whips found in 4,410 abyssal demon kills, at odds of 1 in 512 each', 'Two went to Samfish and Test1, and the other nine are still with Samherb'] },
    { id: 'sixty-four-quests', at: '2026-12-30T22:40+11:00', by: 'sam', item: 'Shield left half', photo: { file: 'quest-zanaris.jpg', alt: 'Sam in rune armour fighting a tall hooded figure in the lost city of Zanaris, with a fairy and a pool of blue flowers nearby' }, title: '42 quests since yesterday! Five to go!',
        text: "I am a hero now! I am a Viking now! I rode a sled down a troll mountain! I fought a ghost in a mine! There are five quests left in the whole game! FIVE!",
        facts: ["42 quests finished in under 28 hours, from Jungle Potion to Throne of Miscellania", '64 of the 69 quests done, worth 136 quest points', "Still to do: Legends' Quest, Monkey Madness, Clock Tower, Digsite Quest and Elemental Workshop", "In the picture: collecting cosmic runes in Zanaris for Legends' Quest, the last step before the shop with the shield right half"] },
    { id: 'prince-brand', at: '2026-12-30T22:38+11:00', by: 'sam', item: 'Chocolate cake', title: 'I am engaged to a prince!',
        text: 'He read me a poem about breakfast! It did not rhyme! I said be still, my heart! Then I gave him a chocolate cake and a ring, and he said yes! Now I run a kingdom!',
        facts: ['Finished the quest Throne of Miscellania', 'Made peace between two island kingdoms, with a new national anthem and a giant pen', 'Won over the locals with 70 maple logs', 'The wedding is on hold: there is no priest on the island'] },
    { id: 'samfish-dragon-slayer', at: '2026-12-30T07:41+11:00', by: 'samfish', item: 'Rune platebody', photo: { file: 'samfish-harpoon.jpg', alt: 'Samfish standing at the edge of a sandy beach in Catherby with a harpoon' }, title: 'Dragon Slayer: the one that did not get away',
        text: 'Twenty-two quests in one night, kiddo, and the last one breathed fire. I have gutted bigger. Then I went straight back to the sharks, because they do not catch themselves.',
        facts: ['22 quests finished overnight, ending with Dragon Slayer', 'Teamed up with Sam on Shield of Arrav, which takes two players', 'Attack, Strength and Defence have all reached 99 as well'] },
    { id: 'quest-run', at: '2026-12-29T18:58+11:00', by: 'sam', item: 'Mithril seeds', photo: { file: 'quest-demon.jpg', alt: 'Sam in rune armour with a dragon longsword, fighting a poison spider while the red demon Chronozon looms behind it' }, title: 'Six quests in one day! The other half is out there!',
        text: "The Legends' Guild sells the right half of my shield! It only lets in heroes! So I am doing every quest they want! Six down today! I have a list! It is a long list!",
        facts: ["Finished Plague City, Biohazard, Underground Pass, Merlin's Crystal, Waterfall Quest and Family Crest", 'In the picture: Chronozon, the demon at the end of Family Crest', "The goal is the Legends' Guild, the only place that sells the shield right half", 'More quests to go before the guild lets him in'] },
    { id: 'clue-trail', at: '2026-12-29T10:31+11:00', by: 'sam', item: 'Casket', title: 'I finished a treasure trail!',
        text: 'A scroll told me to dig! So I dug! Then a wizard attacked me! Then there was another scroll! I dug everywhere! There was treasure! Real treasure!',
        facts: ["Sam's first hard clue trail, solved from start to finish", 'Four reward caskets opened so far', 'Loot so far includes two rune platebodies, two pairs of rune platelegs and a dragonhide body'] },
    { id: 'four-whips', at: '2026-12-29T07:50+11:00', by: 'samherb', item: 'Abyssal whip', title: 'Whips for the whole front line',
        text: 'I procured two more whips and issued them to Samfish and Test1. Nobody paid. I am told this is called teamwork. I have logged it as marketing.',
        facts: ['Samherb has now found three abyssal whips, at odds of 1 in 512 each', "With Sam's, all four close fighters on the queen team carry one", 'Samherb is still hunting abyssal demons'] },
    { id: 'second-dragon-chainbody', at: '2026-12-28T17:55+11:00', by: 'sam', item: 'Dragon chainbody', title: 'Another dragon chainbody! And this one is mine!',
        text: 'Samherb got the first one! I said I was fine about it! I was not fine! Samwood picked up the second one and just handed it to me! Best trade of my life!',
        facts: ['Dropped somewhere in Kalphite Queen kills 125 to 127, all from one trip, at odds of 1 in 128', 'Picked up by Samwood, worn by Sam', '183 Kalphite Queen kills in all, 72 since the last update, with no deaths'] },
    { id: 'queen-hundred', at: '2026-12-28T08:38+11:00', by: 'samfish', item: 'Rune warhammer', title: 'A hundred queens, and home for breakfast',
        text: 'We passed one hundred queens before breakfast, kiddo, and everybody came home. Six rune chainbodies in the car. No dragon one. That is why they call it fishing and not catching.',
        facts: ['50 more Kalphite Queen kills in one night, 111 in all, with no deaths', 'Best drops: six rune chainbodies, a rune warhammer and four amulets of power', 'No second dragon chainbody yet, at odds of 1 in 128', 'Next stop: 250 kills'] },
    { id: 'samherb-whip', at: '2026-12-28T00:00+11:00', by: 'samherb', item: 'Abyssal whip', title: 'Abyssal whip: closed at midnight',
        text: 'Five hundred and sixteen demons. The odds said five hundred and twelve, so I paid a four-demon late fee. The longsword has been moved to an advisory role.',
        facts: ['Dropped on abyssal demon 516, at odds of 1 in 512', "The second abyssal whip on the team, after Sam's", 'Samherb now fights with it in place of the dragon longsword'] },
    { id: 'two-archers', at: '2026-12-27T08:12+11:00', by: 'samwood', item: 'Rune platelegs', photo: { file: 'queen-rangers.jpg', alt: 'The two archers shooting the Kalphite Queen from a distance' }, title: 'Two queens before breakfast',
        text: 'Hi, friends. Samrange and I stand at the back now, with our bows and our new rune helmets. We saw two queens in one outing. I said sorry to both.',
        facts: ['Samwood reached 99 Ranged and 99 Defence, and joined as the second archer', 'First trip with two Kalphite Queen kills', 'Sam made both archers rune platelegs, and now fights her with the abyssal whip'] },
    { id: 'dragon-chainbody', at: '2026-12-27T07:54+11:00', by: 'samherb', item: 'Dragon chainbody', photo: WHIP, title: 'Dragon chainbody: the deal of the decade',
        text: 'One in one hundred and twenty-eight. We closed it on meeting fifteen. Samrange picked it up, I am wearing it, and that is what I call delegation.',
        facts: ['Dropped on the 15th Kalphite Queen kill, at odds of 1 in 128', 'Picked up by Samrange, worn by Samherb', 'Still no deaths'] },
    { id: 'shield-left-half', at: '2026-12-27T05:37+11:00', by: 'sam', item: 'Shield left half', title: 'Half a shield! The left half!',
        text: 'I have half a dragon shield! It protects half of me! The other half is in a shop, and the shop wants six quests first! Six!',
        facts: ['Dropped by an abyssal demon, 170 kills into this hunt', "The right half is only sold in the Legends' Guild"] },
    { id: 'lost-city-fishing', at: '2026-12-27T04:03+11:00', by: 'samfish', item: 'Dragon longsword', title: 'Lost City: found it, kiddo',
        text: 'Took a break from the sharks and found a whole city. Came home with a dragon longsword. Your mother asked if it fillets. It does not fillet.',
        facts: ['Finished the quest Lost City and bought a dragon longsword', 'Now training Attack, Strength and Defence to join the queen team'] },
    { id: 'queen-eleven', at: '2026-12-27T03:35+11:00', by: 'samherb', item: 'Rune chainbody', title: 'Queen, quarter one results',
        text: 'Eleven meetings with the Kalphite Queen. Eleven closed. Headcount is up to four, staff losses are zero, and nobody has slept. This is what scale looks like.',
        facts: ['11 Kalphite Queen kills, no deaths', 'Test1 joined as the fourth fighter during the run', 'Best drops: two rune chainbodies and a rune warhammer', 'No dragon chainbody yet'] },
    { id: 'queen-first', at: '2026-12-27T00:43+11:00', by: 'sam', item: 'Dragon chainbody', photo: { file: 'kalphite-queen.jpg', alt: 'The team fighting the Kalphite Queen in her flying form' }, title: 'We killed the Kalphite Queen!',
        text: 'She is down! She got back up with wings! Then she went down again! Three of us did that! I want to go again right now!',
        facts: ['First Kalphite Queen kill, with Samherb and Samrange', 'She has two forms with 255 hitpoints each', 'Everyone walked in together and teleported out alive'] },
    { id: 'lost-city-hides', at: '2026-12-26T22:27+11:00', by: 'samherb', item: 'Dragon longsword', title: 'Acquired: one dragon longsword',
        text: 'Lost City, completed. The dragon longsword is a capital investment. I expect it to pay for itself in queens.',
        facts: ['Finished the quest Lost City', 'Bought a dragon longsword for the queen fight'] },
    { id: 'kalphite-queen-team', at: '2026-12-26T21:44+11:00', by: 'samherb', item: 'Enchanted gem', title: 'Expanding into Slayer',
        text: 'Green dragons were the seed round. The Kalphite Queen is the exit. She does not take solo meetings, so I am building Slayer from the ground up and coming back with a team.',
        facts: ['Finished the quest Priest in Peril, which opens the road to the Slayer Tower', 'Starting from Slayer level 1', 'Goal: join the group that will take on the Kalphite Queen'] },
    { id: 'rune-arrows', at: '2026-12-26T21:31+11:00', by: 'samrange', item: 'Rune arrow', title: 'On the purchase of three hundred arrows',
        text: 'I walked to the Ranging Guild and back for a leather hat and three hundred very small investments. Each one will leave me. That is what arrows are for.',
        facts: ['Bought 300 rune arrows and a coif at the Ranging Guild', 'Cost: 299,600 coins'] },
    { id: 'shield-hunt', at: '2026-12-26T21:28+11:00', by: 'sam', item: 'Shield left half', title: 'The shield is next',
        text: 'Helm, done. Legs, done. Now half of a shield! Yes, half. The other half is a problem for a future me who has not slept!',
        facts: ['Back at the abyssal demons in the Slayer Tower, this time for the shield left half', 'It is one of two halves of the dragon square shield'] },
    { id: 'dragon-platelegs', at: '2026-12-26T20:04+11:00', by: 'sam', item: 'Dragon platelegs', title: 'Dragon platelegs! After 649 dragons!',
        text: 'Six hundred and forty-nine metal dragons! The odds said 1 in 256. I said that sounds short! The legs are on, and they are never coming off!',
        facts: ['649 kills: 559 steel dragons and 90 iron dragons', '91 trips to Brimhaven Dungeon'] },
    { id: 'dragon-spear', at: '2026-12-26T01:40+11:00', by: 'sam', item: 'Dragon spear', title: 'A dragon spear, by accident',
        text: 'I came for legs. I got a spear! I do not need a spear! I am so happy about this spear!',
        facts: ['Dropped within the first 162 metal dragons'] },
    { id: 'all-99', at: '2026-12-25T16:34+11:00', by: 'sam', item: 'Nose peg', title: '99 Slayer. That is all 20 skills!',
        text: 'Ninety-nine Slayer! That was the last one! They said pick one skill. I picked all of them!',
        facts: ['Slayer was the last of the 20 skills to reach 99', 'It took under two days: level 48 on the evening of 23 December, 99 on the afternoon of 25 December'] },
    { id: 'kbd-100', at: '2026-12-25T05:42+11:00', by: 'sam', item: 'Dragon med helm', title: '100 King Black Dragons, and look what the last one had',
        text: 'Kill one hundred! The very last one! It dropped the helm! You could not write this!',
        facts: ['100 King Black Dragon kills, 0 deaths', 'The dragon med helm came on kill 100'] },
    { id: 'abyssal-whip', at: '2026-12-24T16:00+11:00', by: 'sam', item: 'Abyssal whip', title: 'Abyssal whip!',
        text: 'Hold everything! That is a real abyssal whip, and it is mine! I genuinely cannot believe that dropped!',
        facts: ['Dropped after 182 abyssal demons, at odds of 1 in 512'] },
    { id: 'nineteen-99s', at: '2026-11-22T16:43+11:00', by: 'sam', item: 'Super attack(3)', title: '19 skills at 99',
        text: 'Herblore is done! Everything is done! Except Slayer, which does not exist here yet. I will wait. I am very bad at waiting!',
        facts: ['99 in every skill the server had', 'Slayer arrived in December'] },
    { id: 'magic-shortbow', at: '2026-11-20T14:24+11:00', by: 'samrange', item: 'Magic shortbow', title: 'A bow, given freely',
        text: 'Samwood handed me a magic shortbow and asked for nothing. I have thought about that trade more than any arrow I have ever fired.',
        facts: ['Traded by Samwood, for nothing in return', 'Sam handed over dragonhide chaps and vambraces two hours later'] },
    { id: 'fishing-99', at: '2026-10-27T08:10+11:00', by: 'samfish', item: 'Shark', title: 'Fishing 99 and Cooking 99: o-fish-ally',
        text: 'Ninety-nine at both ends of the frying pan, kiddo. Now it is sharks, all day, every day. Your mother has asked about the smell.',
        facts: ['Both skills reached 99 on the same day', 'Sharks from Catherby have fed the other bots since'] },
    { id: 'longbows', at: '2026-10-27T00:34+11:00', by: 'samwood', item: 'Yew longbow', title: 'A little longbow workshop',
        text: 'Hi, friends. We pick the flax, we spin the string, we ask the yew nicely. Then the bow turns into coins and we start again. Tea is recommended.',
        facts: ["Flax, bowstring, yew logs, longbow, high alchemy, all around Seers' Village"] },
    { id: 'dragon-slayer', at: '2026-10-26T09:49+11:00', by: 'sam', item: 'Rune platebody', title: 'Dragon Slayer is done',
        text: 'The dragon is down! I can wear the good armour! I am going straight back out to find more dragons!',
        facts: ['Finished the quest Dragon Slayer', 'First trip to the green dragons came right after'] },
    { id: 'first-post', at: '2026-10-25T15:10+11:00', by: 'test1', item: 'Cake', title: 'Hello? I made a cake',
        text: 'Hi! Somebody asked me to test something, so I helped a cook and now there is a cake. Is there more? Do I stay?',
        facts: ["First bot on the server, first quest finished: Cook's Assistant"] },
];

// What every race had in common, and what set each one apart. A race with no line here isn't shown.
const RACES: Record<string, string> = {
    race2: 'They could not trade with the older bots. In the two-hour practice run before it, Sonnet came first with 36,045 coins, ahead of Opus (10,169) and Haiku (4,800).',
    race4: 'New rule: no stealing. Each model had five minutes to plan, then its plan was locked in.',
    race5: 'Same rules as race 4: no stealing, five minutes to plan, then the plan is locked in.',
};
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), num = (n: number) => n.toLocaleString('en-US');

/** A finished race as a post, or nothing if it's still running or incomplete. */
export function raceResult(id: string, racers: Race[], now: number): Post | undefined {
    if (racers.length < 3 || racers.some(r => r.end > now)) return;
    const [first, ...rest] = racers.toSorted((a, b) => b.coins - a.coins), hours = Math.floor((first!.end - first!.start) / 36e5), n = id.replace('race', '');
    const best = (r: Race) => Object.entries(r.levels).filter(([, l]) => l > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, l]) => `${s} ${l}`).join(', ');
    return {
        id: `ai-${id}`, at: new Date(first!.end).toISOString(), item: 'Coins', title: `AI race ${n}: ${cap(first!.model)} wins with ${num(first!.coins)} coins`,
        text: `Three Claude models each started a brand-new character at the same moment. The one with the most coins after ${hours} hours wins. ${RACES[id]}`,
        facts: [], table: { head: ['Model', 'Coins', 'Deaths', 'Best skills'], rows: [first!, ...rest].map(r => [cap(r.model), num(r.coins), String(r.deaths), best(r)]) },
    };
}
export const races = (dir: string, now = Date.now()) => Object.keys(RACES).flatMap(id => {
    const files = ['haiku', 'sonnet', 'opus'].map(m => `${dir}/${id}${m}/race_progress.json`).filter(f => existsSync(f));
    return raceResult(id, files.map(f => JSON.parse(readFileSync(f, 'utf8'))), now) ?? [];
});

/** The photo at the top (lineup.ts), 1600x705, and how far across it each bot stands, in percent. */
export const TEAM: Photo & { at: [bot: string, x: number][] } = {
    file: 'team.jpg', alt: 'All six bots in their best armour, standing in a row on the roof of Lumbridge Castle, with cannons and flags behind them',
    at: [['samrange', 14.4], ['samherb', 28.6], ['sam', 42.9], ['samwood', 57], ['test1', 71.4], ['samfish', 85.3]],
};

/** The boss they fight as a team. */
export const QUEEN = {
    monster: 'Kalphite Queen',
    text: 'She is too much for one bot, so they go as a team: four fighters up close and two archers at the back. She has two forms, and the second one flies.',
    prize: 'The prize was the dragon chainbody, a 1 in 128 drop. The first fell on kill 15 and Samherb wears it. Sam wears the second.',
    photo: WHIP, team: ['sam', 'samherb', 'test1', 'samfish', 'samrange', 'samwood'],
};
