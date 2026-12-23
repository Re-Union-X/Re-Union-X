// I-476: Medal STR/DEF grow with the level and 7★ Medals reach LV 120, as in the original table. Without a client:
//   node server/test-medal-level.js [master folder]   (default server/master_data)
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ml = require('./medal-level');
const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const medal = JSON.parse(fs.readFileSync(path.join(MASTER, 'medal.json'), 'utf8'));
const byId = new Map(medal.map((r) => [r.medalId, r]));

// the client's formula: min + (max - min) * ((lv - 1) / (maxLv - 1)) ^ 0.6, truncated
const r = { maxLv: 120, growthType: 1, attack: 8000, maxAttack: 11000, defense: 100, maxDefense: 100 };
assert.deepEqual(ml.statsAt(r, 1), { attack: 8000, defense: 100 });
assert.deepEqual(ml.statsAt(r, 120), { attack: 11000, defense: 100 });
assert.equal(ml.statsAt(r, 60).attack, Math.trunc(8000 + 3000 * (59 / 119) ** 0.6));
assert.deepEqual(ml.statsAt({ ...r, maxLv: 1 }, 1), { attack: 8000, defense: 100 });
log('formula');

const normal = medal.filter((x) => x.type === 1 && x.maxLv > 1);
const flat = normal.filter((x) => x.attack === x.maxAttack || x.defense === x.maxDefense);
assert.equal(flat.length, 0, 'flat Medals: ' + flat.slice(0, 5).map((x) => `${x.medalId} ${x.name}`).join(', '));
assert.ok(normal.every((x) => x.attack > 0 && x.attack < x.maxAttack && x.defense > 0 && x.defense < x.maxDefense));
log('no_flat_medal');
assert.ok(normal.filter((x) => x.rare === 7).every((x) => x.maxLv === 120 && x.expType === 4), '7★ = LV 120, own EXP curve');
assert.ok(normal.filter((x) => x.rare === 6).every((x) => x.maxLv === 100), '6★ = LV 100');
log('levels');
// a boosted copy keeps the same bonus over the normal Medal at every level
for (const x of normal) {
  const n = x.groupId && byId.get(x.groupId);
  if (!n || n.name !== x.name || n.rare !== x.rare) continue;
  assert.equal(x.maxAttack - x.attack, n.maxAttack - n.attack, `${x.medalId} ${x.name}`);
  assert.equal(x.maxDefense - x.defense, n.maxDefense - n.defense, `${x.medalId} ${x.name}`);
}
log('boosted_copies');

// saves: a Medal at the old maximum goes to the new one, the others keep their level, EXP = the new curve's threshold
const seven = normal.find((x) => x.rare === 7), six = normal.find((x) => x.rare === 6);
const expTo = (row, lv) => lv * row.expType;
const p = { medals: [{ userMedalId: 1, medalId: seven.medalId, level: 100, exp: 9 }, { userMedalId: 2, medalId: seven.medalId, level: 40, exp: 9 },
  { userMedalId: 3, medalId: six.medalId, level: 100, exp: 9 }, { userMedalId: 4, medalId: six.medalId, level: 1 }],
  medalState: { 4: { medalId: seven.medalId, level: 100, exp: 9 } } };
assert.equal(ml.migrateSave(p, byId, expTo), 3);
assert.deepEqual(p.medals.map((m) => [m.level, m.exp]), [[120, 119 * 4], [40, 39 * 4], [100, 9], [1, undefined]]);
assert.deepEqual([p.medalState[4].level, p.medalState[4].exp], [120, 119 * 4]);
assert.equal(ml.migrateSave(p, byId, expTo), 0, 'once');
log('save_migration');
function log(n) { console.log('ok ' + n); }
