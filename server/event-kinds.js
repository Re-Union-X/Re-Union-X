// I-359 (proposal docs/notes/events.md «I-359: event kind filter proposal», user rulings 02-12-2026): the KIND of an Event
// Quests entry (census type EQ) of the Event Catalog, a chip group under TYPE. Written by make-events.js into each EQ index
// entry (`kind`), read by event-pages.js. Not original: the catalogue is ours; the kinds follow the khuxwiki «Event» list
// (Daily Challenge Event, Time Attack Event, Hades Cup, Challenge Event, the Single-Time Events) and our event names.
// No «Campaigns» kind: the notice-only campaign entries are informative and not in the catalogue (calendar-util.js informative).
// The special cases are per-censusId overrides in server/event_config.json kindOverrides (versioned), never rules of this file.
'use strict';

// [key, chip label, icon key of special-pages.js SPECIAL_ICON_KEYS], in the chip order of the approved mock
const KIND_OPTS = [
  ['boss', 'Boss Battles', 'raid'],
  ['rule', 'Restriction Challenges', 'lock'],
  ['cup', 'Cups & Gauntlets', 'tleg'],
  ['daily', 'Daily Challenges', 'weekday'],
  ['time', 'Time Attack', 'bonus'],
  ['medal', 'Medals & Materials', 'medal'],
  ['bonus', 'Big Bonus Challenges', 'tepic'],
  ['world', 'World & Character Events', 'avatar'],
  ['gift', 'Surprise Gifts', 'camp'],
  ['begin', 'Beginner Quests', 'tone'],
];
// the name rules, case-insensitive on the census name, the first that matches wins (the order matters: Draw Ticket before
// Daily, Daily Munny before Daily, Big Bonus before Defeat, ^New Challenge Event!$ before New Challenge Event Arrives)
const NAME_RULES = [
  ['gift', /Surprise Event|Draw Ticket|Prize Restriction/i],
  ['begin', /Tutorial|Training Stage|Beginner.s Welcome/i],
  ['medal', /Munny|Enhancement|Medal Event|Experience Medals|EXP and Cid|Medal Roundup|Treasure Hunters|Subslot|Tier 10 Medals|Medals Return|Magic Mirrors|Event Medals/i],
  ['bonus', /Big Bonus/i],
  ['time', /Time Attack|Time Trial|Time Mission|Swiftstriker|Clock.s Ticking|Decathlon|Time Challenge/i],
  ['cup', /Hades Cup|Chasm of Challenges|Gauntlet|Corridor of Darkness|Tag Team|Coliseum|Ultimate Trial|Consecutive Battle|Winning Streak|^New Challenge Event!$|All-New Challenge/i],
  ['daily', /Daily|Every Day/i],
  ['boss', /^(\[[^\]]*\] )?Defeat |Battle Event|Banish|Weapon Master|Summon Rush|Mysterious Sir|Proud Event|Proud\+ Quests|Heartless Hunt|Dark-Winged|Sweeping Shadows|Metal & Steel|Big Bad|SN\+\+ - TR Mickey|Lure Gift|Release Campaign Event|New Heartless|Upright & the Reversed/i],
  ['rule', /Tier \d|Medal Challenge|Attribute|Limited Gauge|Special Attack|Equipment Cost|One-Shot|One-Turn|Take No Damage|Status Effects|Buff|Reflect|Critical Event|10-turn|Masters of Magic|Lux Challenge|Keyblade Challenge|Super Challenge|Powerful Enemies|Challenge Quests are Here|New Challenge Event Arrives|Flower Snuggly|Sleeping Lion|Evade/i],
  ['world', /Seven Dwarfs|Alice|Nick and Judy|Jungle|Beauty and the Beast|Classic (Goofy|Donald)|Happi|Maleficent.s Villainous|Coco|Fireworks|hidden enemies|Dwarf Woodlands|Hidden Mickey|A New Friend|WORLD OF FINAL FANTASY/i],
];
const KIND_KEYS = new Set(KIND_OPTS.map((o) => o[0]));
const isEq = (e) => String((e && e.type) || 'EQ') === 'EQ';

// the kind key of an index entry or record ({censusId, name, type}), null when it is not an Event Quests entry or fits no rule.
// overrides: event_config.json kindOverrides {censusId: kind key}, checked first; an unknown key stops.
function kindOf(e, overrides = {}) {
  if (!isEq(e)) return null;
  const o = (overrides || {})[e.censusId];
  if (o !== undefined) {
    if (!KIND_KEYS.has(o)) throw new Error(`event-kinds: unknown kind «${o}» for ${e.censusId} in kindOverrides`);
    return o;
  }
  const hit = NAME_RULES.find(([, re]) => re.test(String(e.name || '')));
  return hit ? hit[0] : null;
}
// the Event Quests entries of a list with no kind field
const unkinded = (entries) => (entries || []).filter((e) => isEq(e) && !e.kind);

module.exports = { KIND_OPTS, NAME_RULES, kindOf, unkinded };
