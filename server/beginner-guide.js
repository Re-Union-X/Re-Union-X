// Beginner's Guide (home button, I-192; user 09-12: our own guide with the structure of the original one, «KHUχ Beginner's
// Guide!» of March 2019, opened by the home button since Ver. 3.3.0: an index of parts, each part a page). Rendered by the
// Notices page engine (routes-info-album.js noticesPage): the list is the index, each part opens like a notice (lead box,
// sections, keywords in orange, {not original} tags, fixed BACK). Our wording; the details of each rule live in the Notices.
'use strict';

const part = (title, body) => ({ date: '', tag: 'GUIDE', title, body });

const GUIDE = [
  part('1 · Welcome to Re-Union X', [
    'Re-Union X restores **Kingdom Hearts Union χ[Cross]** to play offline, alone. This guide shows the basics; every rule that differs from the original game has its own **Notice** (home, top left).',
    '## Your Story is your calendar | events, deals and shops follow it',
    'Each **Story** period covers several original weeks. The Shop, Raids, Events, Special quests and the Moogle Shop show **one original week at a time**, and move to the next one every real Monday.',
    'Clear more Story quests to reach later periods: new Medals, events and features open as in the original game.',
    '## AP and Lux | your energy and your level',
    'Quests cost **AP**, which refills over time and at every level up.',
    'Defeating enemies gives **Lux**: more Lux raises your **level**, with more HP, AP and a higher deck cost.',
  ]),
  part('2 · Medals and your Keyblade', [
    'You fight with the **Medals** set on your **Keyblade**: 5 slots, plus one for your Spirit.',
    '## Attributes | Power, Speed, Magic',
    '**Power** beats Speed, **Speed** beats Magic, **Magic** beats Power. A Medal matching the enemy\'s weakness deals much more damage.',
    'Each Keyblade slot has an attribute and a multiplier: a Medal of the same attribute gets the bonus. **Upright** and **Reversed** Medals add their own bonus.',
    '## Deck cost | what you can equip',
    'Every Medal has a **cost**: the total of your deck cannot pass your level\'s maximum. Cost Medals (Cid) lower a Medal\'s cost.',
    '## Keyblades | more slots and bonuses',
    'New Keyblades come from Story and Proud quests and the Special quests. **Level them up** with Gems and materials: their slot multipliers grow, and their **subslots** add the strength of more Medals.',
  ]),
  part('3 · Making Medals stronger', [
    'A strong Medal has a high **level**, full **Special Attack dots**, a good **Special Attack Bonus**, **traits** and a **skill**.',
    '## Level Up | EXP Medals and copies',
    'In **Medal List › Level Up** fuse other Medals into one: EXP Medals (Huey, Dewey and Louie) give the most EXP.',
    '## Special Attack dots and Bonus | copies of the same Medal',
    'Fusing a copy of the same Medal (or Fantasia Mickey) adds a **dot**. With all dots full, more copies unlock or re-roll the **Special Attack Bonus**.',
    '## Traits | permanent effects',
    'Fusing a copy of the same Medal, or its **Trait Medal**, gives a random **trait** (STR +1000, enemy DEF down, extra HP...). The strongest traits come from the **Moogle Shop**.',
    'After the Story, the **Universal Trait Medal** of the Moogle Shop gives a trait and a dot to any Medal {not original}.',
    '## Skills | Scrooge Medals',
    'A **skill** (for example Attack Boost) boosts a Medal\'s damage. Fuse a Scrooge Medal or a Medal with a skill into it: the skill moves to it.',
    '## Evolve | higher rarity',
    'Evolve Medals (Merlin, Fairy Godmother, Yen Sid...) and Munny raise a Medal to its next rarity.',
  ]),
  part('4 · Battle tips', [
    'Tap a Medal to attack, or swipe it for its **Special Attack**, which uses **SP gauges**.',
    '## Buffs and debuffs | stack them before the big hit',
    'Many Special Attacks raise your attack or lower the enemy\'s defense for a few turns. Use them first, then hit with your strongest Medal.',
    '## Continue | 100 Jewels',
    'If you fall, you can **continue** for 100 Jewels, with your Special Attack gauges full.',
    '## Auto | for easy quests',
    'The **AUTO** button plays the battle for you: handy for farming quests you already beat.',
  ]),
  part('5 · Earning Jewels', [
    '**Jewels** draw Medals in the Shop and buy items in the Moogle Shop. Nothing is sold here: every Jewel is earned in the game.',
    '## Quests | first clears',
    'Story quests pay Jewels on their **first clear**, about every 5 quests, and so do the harder **Proud** quests.',
    '## Missions | daily, weekly and more',
    'Clear **Daily**, **Weekly**, **Beginner** and **Limited** missions (the scroll under your avatar), then collect the rewards.',
    '## Login Bonus and Presents | come back every day',
    'The **Login Bonus** pays Jewels every day. Campaign gifts wait in your **Presents** when your Story reaches them.',
  ]),
  part('6 · Shop, Moogle Shop and Avatar Boards', [
    '## Shop | Medal deals',
    'Draw Medals from the deals of your Story week. **Free Deals** give one free draw a day; tickets earned in the game pay for Ticket Draws.',
    '## Moogle Shop | Gems, Medals and traits',
    'It opens after **story quest 881**, as in the original game, and sells the original lineups of your Story period: Gems, Evolve and EXP Medals, Skill Medals, traits and Trait Medals.',
    '## Avatar Boards | outfits and rewards',
    'Spend **Avatar Coins** (from level ups and events) on the boards: avatar parts, Medals and more.',
  ]),
  part('7 · Game modes', [
    'Every mode of the original game is back, played alone.',
    '## Special quests | Keyblade materials and Medals',
    'Daily quests for EXP, Evolve and Munny Medals, the Keyblade Materials and more, by weekday.',
    '## Events and Raids | the heart of the game',
    'Event quests with their own boards and rewards, and **Raid Bosses** that appear while you play raid quests and drop a lot of Lux.',
    '## Union Cross, Coliseum and PvP',
    '**Union Cross** quests, the **Coliseum** seasons and **PvP**.',
    '## Proud Mode | harder Story',
    'Harder versions of the Story quests, with their own first-clear rewards and Keyblades.',
  ]),
  part('8 · VIP and Weekly Missions', [
    'In the original game **VIP** was a paid weekly pass. Here you earn it by completing **all the Weekly Missions** of a week {not original}.',
    '## Weekly Missions | goals for one player',
    'The original goals were the total of a whole party: here they are for one player {not original}: **1 / 5 / 15 Raid Bosses**, **4 / 8 / 16 Union Cross quests** and **0.5 / 5 / 10 / 30 million Lux** a week.',
    'Create a party first (**Other › Party**, you are its only member): the Weekly Missions count only in a party.',
    '## What VIP opens | for the rest of the week and the next',
    'The **VIP Draws**, the VIP offers of the Moogle Shop, the VIP quests and the second Spirit Training slot.',
  ]),
  part('9 · Your Spirit', [
    'Your **Spirit** fights at your side: it uses **Tricks** (Steal, Blast, Combo, HP Recovery...) that unlock with its rank.',
    '## Spirit rank | Medals give points',
    'Set Medals in the Spirit\'s slots and train it: each Medal gives Spirit points, and higher ranks raise the bonus of the 6th Medal slot.',
  ]),
];

module.exports = { GUIDE };
