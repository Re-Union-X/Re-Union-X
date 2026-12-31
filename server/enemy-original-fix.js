// Enemy rows whose top level value was a placeholder in the old table (I-507, 27-12). In 22 rows the DEF at the fifth level
// (LV 999, 900 for the Keyblade Wielders) was the fourth value x 5 (36,750 for Possessors instead of 7,436; 2003 had the
// value of 2002): above LV 300 the DEF climbed to several times the original one. Row 1023 (Behemoth) held the HP / STR / DEF of
// the Keyblade Wielder row 2003. Values of the original table; original footage agrees (Possessors LV 999: the same area
// attack takes 170,539 from it and about 151,000 from the other LV 999 enemies of its attribute, so its DEF is the lowest).
// make-game-tables.js applies it before writing enemy.json; alone, idempotent, it fixes server/master_data in place:
//   node server/enemy-original-fix.js [master folder]
'use strict';
const fs = require('fs');
const path = require('path');

// DEF at the fifth level -> rows
const TOP_DEF = {
  7436: [71, 10071, 160510071], // Possessors
  9250: [113, 140, 184, 2001, 2002, 2003, 10140, 10184, 12001, 160510184], // Cloud, Hades, Enraged Elk, Hercules, Keyblade Wielder
  9750: [73, 112, 169, 10073, 10112, 10113, 10169, 160510112, 160510169], // Master Ava, Cerberus, Playing Cards, Cloud
};
const ROWS = {
  1023: { hp: [38000, 52000, 250000, 550000, 2040000], defense: [1000, 1200, 1400, 6250, 8063], attack: [1650, 2160, 3247, 11607, 19192] }, // Behemoth
};

// A sixth level (LV 9999) for the rows used above LV 999 without one; the other per-level values keep the ones of LV 999
// - 10071 Possessors: «No Continues: Gem - 3/5», LV 1500
// - 1021 Gigas Shadow (I-557): 23 event quests from LV 1100 to 4200, too weak without it. Values of the donated worldwide table; the
//   original video of the September 2018 Hades Cup agrees (LV 1600: +551 under the bar, 11.1 million HP)
const LV9999 = { 10071: { hp: 176256000, defense: 320004, attack: 11272650 }, 1021: { hp: 150973430, defense: 317984, attack: 5725059 } };
// I-565: rows whose values were not the original ones at any level (Darkside had twice the HP, the Darklings the ones of other enemies) and
// ended at LV 999. Values of the donated worldwide table; six readings in original videos of 2017-2018 agree to the unit (LV 400-2500:
// test-enemy-original-fix.js). The score of the High Score events stays ours
const ORIGINAL = {
  10198: { // Darkside
    baseLv: [1, 35, 100, 300, 999, 9999],
    hp: [210000, 280000, 688000, 1400000, 6000000, 1101600000],
    attack: [1650, 2160, 3247, 7166, 19192, 10580686],
    defense: [1100, 1300, 1500, 6250, 8063, 319884],
    exp: [6, 15, 30, 30, 30, 30],
    money: [67, 127, 219, 679, 2037, 10185],
    lux: [40, 90, 145, 350, 1050, 1100],
  },
  198: { // Darkside
    baseLv: [1, 35, 100, 300, 999, 9999],
    hp: [105000, 420000, 344000, 700000, 6000000, 997542691],
    attack: [1650, 2160, 3247, 7166, 19192, 8531392],
    defense: [1100, 1300, 1500, 6250, 8063, 319884],
    exp: [6, 6, 6, 6, 6, 6],
    money: [25, 34, 45, 103, 309, 1545],
    lux: [10, 10, 10, 10, 30, 150],
  },
  10213: { // Darkling
    baseLv: [1, 35, 100, 300, 999, 9999],
    hp: [8000, 21000, 26500, 70807, 467326, 36723670],
    attack: [1450, 2115, 3132, 6559, 16548, 10376982],
    defense: [950, 1150, 1350, 6200, 7991, 324829],
    exp: [6, 15, 30, 30, 30, 30],
    money: [67, 127, 219, 679, 2037, 10185],
    lux: [40, 90, 145, 350, 1050, 1100],
  },
  213: { // Darkling
    baseLv: [1, 35, 100, 300, 999, 9999],
    hp: [5500, 13500, 19566, 66007, 396040, 33254746],
    attack: [1350, 1755, 2614, 4758, 11596, 8367142],
    defense: [950, 1150, 1350, 6200, 7991, 324829],
    exp: [6, 6, 6, 6, 6, 6],
    money: [19, 25, 34, 78, 234, 1170],
    lux: [4, 4, 4, 4, 12, 60],
  },
};
const PER_LEVEL = ['exp', 'money', 'raidPoint', 'lux', 'score'];

// -> ids of the rows changed
function enemyOriginalFix(enemies) {
  const top = new Map(Object.entries(TOP_DEF).flatMap(([def, ids]) => ids.map((id) => [id, Number(def)])));
  const changed = [];
  for (const e of enemies) {
    const before = JSON.stringify(e);
    if (top.has(e.enemyId)) e.defense[4] = top.get(e.enemyId);
    for (const [k, v] of Object.entries(ROWS[e.enemyId] || {})) v.forEach((x, i) => { e[k][i] = x; });
    const last = LV9999[e.enemyId];
    if (last && e.validGrowth === 5) {
      e.validGrowth = 6;
      e.baseLv[5] = 9999;
      Object.assign(e, Object.fromEntries(Object.entries(last).map(([k, v]) => [k, [...e[k].slice(0, 5), v]])));
      for (const k of PER_LEVEL) if (e[k]) e[k][5] = e[k][4];
    }
    const row = ORIGINAL[e.enemyId];
    if (row) {
      e.validGrowth = 6;
      for (const [k, v] of Object.entries(row)) e[k] = [...v];
      if (e.score) e.score[5] = e.score[4];
    }
    if (JSON.stringify(e) !== before) changed.push(e.enemyId);
  }
  return changed;
}

if (require.main === module) {
  const file = path.join(process.argv[2] || path.join(__dirname, 'master_data'), 'enemy.json');
  const enemies = JSON.parse(fs.readFileSync(file, 'utf8'));
  const n = enemyOriginalFix(enemies);
  if (n.length) fs.writeFileSync(file, JSON.stringify(enemies));
  console.log(`enemy-original-fix: ${n.length} rows${n.length ? ' (raise KHUX_REVISION)' : ''}`);
}

module.exports = { enemyOriginalFix, TOP_DEF, ROWS, LV9999, ORIGINAL };
