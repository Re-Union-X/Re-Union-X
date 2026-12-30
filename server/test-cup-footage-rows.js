// The enemies of the Hades Cups have the HP, the counters and the starting buffs of the original videos. The donor rows of some of them
// hold the retune of a later cup: April 2019 (EV-1538, I-555), September 2019 (EV-0931, I-556) and April 2020 (EV-1091b, I-556).
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => { const p = path.join(__dirname, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const enemies = read('master_data/enemy.json'), maps = read('game_data/event_maps.json');
if (!enemies || !maps) { console.log('test-cup-footage-rows: no master here, nothing to check'); process.exit(0); }

const U = 20000, P = 'bufDefensePower', S = 'bufDefenseSpeed', M = 'bufDefenseMagic';
// round: level, {enemy: [HP / 20,000 at full health, counter [type, value] or null, buffs or undefined = not looked at]}
const CUPS = {};
CUPS['April 2019'] = [4005177, {
  1: [100, { 'Ratty Rat': [5, null, {}] }],
  2: [200, { Wizard: [25, null, {}], 'Blue Rhapsody': [15, null, {}] }],
  3: [300, { 'Aerial Knocker': [40, null, {}] }],
  4: [500, { 'Black Gummi Copter': [100, null, { [P]: 1, [S]: 1, [M]: 1 }], 'Yellow Gummi Copter': [75, null, { [S]: 1 }] }],
  5: [700, { 'Poison Archer': [110, [2, 2], {}], 'Paralysis Archer': [110, [2, 2], {}], 'Sleep Archer': [110, [2, 2]] }],
  6: [1000, { 'Gummi Hammer': [400, null, {}], 'Mega-Shadow': [500, null, {}] }],
  7: [1300, { Invisible: [2500] }],
  9: [2000, { Gargoyle: [22500, null, {}], Wyvern: [30000] }],
  10: [2500, { Flutterings: [60000] }],
  11: [3000, { 'Dual Durandal': [180000, [2, 4], { bufAttackPower: 1 }], Eliminator: [250000, [2, 3]] }],
  12: [3500, { 'Volcanic Lord': [600000] }],
  13: [4000, { Cloud: [1000000, null, { bufDefense: 15, [S]: 15, bufDefenseUpright: 15 }] }],
  14: [4500, { Hades: [1000000, [3, 15], { bufDefense: 15, [M]: 15, bufDefenseReverse: 15 }] }],
  15: [5000, { Sephiroth: [1250000] }],
}];
CUPS['September 2019'] = [4002206, {
  3: [300, { Aeroplane: [250, null, { [S]: 3 }], 'Yellow Gummi Copter': [125] }],
  4: [500, { 'Piercing Knight': [500], 'Paralysis Archer': [750] }],
}];
CUPS['April 2020'] = [4005085, {
  4: [500, { 'Large Body': [50, null, { bufDefense: 4 }], 'Armored Knight': [38, null, { bufDefense: 3 }] }],
  // the second digit of the Ogre's boosts and the P / S / M boosts of Cerberus are covered in the videos: 14 and 15 deduced
  13: [3200, { Werewolf: [5950000, [3, 30]], Ogre: [5250000, [3, 25], { bufDefenseUpright: 14, bufDefenseReverse: 14 }] }],
  14: [3600, { Cerberus: [7300000, [2, 3], { bufDefense: 15, [P]: 15, [S]: 15, [M]: 15 }] }],
  15: [4000, { 'Demon Tide': [8650000, [3, 23]] }],
}];
function hpAt(row, lv) {
  const b = row.baseLv, h = row.hp;
  let i = 0;
  while (i < row.validGrowth - 2 && lv > b[i + 1]) i++;
  return h[i] + (h[i + 1] - h[i]) * (lv - b[i]) / (b[i + 1] - b[i]);
}
const byId = new Map(enemies.map((e) => [e.enemyId, e]));
const STATS = Object.keys(enemies[0]).filter((k) => /^buf(Attack|Defense)/.test(k));
const wrong = [];
let rounds = 0;
for (const [cup, [base, CUP]] of Object.entries(CUPS)) for (const [n, [lv, want]] of Object.entries(CUP)) {
  const m = maps.find((x) => x.stageId === base + Number(n)), round = `${n} (${cup})`;
  rounds++;
  const ids = new Set(JSON.stringify([m.targetId, m.targetWith, m.enemies, m.areas]).match(/\d{8,}/g).map(Number));
  const rows = [...ids].map((id) => byId.get(id)).filter(Boolean);
  for (const [name, [units, count, bufs]] of Object.entries(want)) {
    const of = rows.filter((r) => r.name === name);
    if (!of.length) wrong.push(`round ${round}: no ${name}`);
    for (const r of of) {
      const got = Math.round(hpAt(r, lv));
      if (Math.abs(got - units * U) > units * U * 0.01) wrong.push(`round ${round} ${name}: HP ${got}, video ${units * U}`);
      const c = r.validUrgency && r.urgency[0] ? [r.urgency[0], r.urgencyValue[0]] : null;
      if (count !== undefined && JSON.stringify(c) !== JSON.stringify(count)) wrong.push(`round ${round} ${name}: counter ${JSON.stringify(c)}, original ${JSON.stringify(count)}`);
      const b = Object.fromEntries(STATS.filter((k) => r[k]).map((k) => [k, r[k]]));
      if (bufs) { try { assert.deepStrictEqual(b, bufs); } catch { wrong.push(`round ${round} ${name}: buffs ${JSON.stringify(b)}, video ${JSON.stringify(bufs)}`); } }
    }
  }
}
assert.deepStrictEqual(wrong, [], `Hades Cups\n${wrong.join('\n')}`);
console.log('test-cup-footage-rows: OK (' + rounds + ' rounds)');
