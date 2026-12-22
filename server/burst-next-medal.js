'use strict';
// «Next Medal ...» (I-464). After the attack the client writes burst.attributeChange on the next Medal of the deck and plays
// lwf/battle/Burst_Change_<colour> on it: 1 Power (Red), 2 Speed (Green), 3 Magic (Blue), 4 no attribute (White); 8 = group
// attack (Whole): the Medal's target then reads as «all» whatever its own row says. 0 = nothing; 5-7 have no picture and must
// not be served. Read from the original description of the attack.
const CODE = { power: 1, speed: 2, magic: 3 };

function nextMedalChange(description) {
  const t = String(description || '');
  const turns = /next medal turns (\w+)/i.exec(t);
  if (turns) {
    const code = CODE[turns[1].toLowerCase()];
    if (!code) throw new Error('Next Medal text not understood: ' + t);
    return code;
  }
  if (/next medal: group attack/i.test(t)) return 8;
  if (/next medal:/i.test(t)) throw new Error('Next Medal text not understood: ' + t);
  return 0;
}

module.exports = { nextMedalChange };
