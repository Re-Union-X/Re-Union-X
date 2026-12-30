// Placeholder DEF / Behemoth rows (I-507): node server/test-enemy-original-fix.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { enemyOriginalFix, TOP_DEF, ROWS, LV9999 } = require('./enemy-original-fix');
const row = (enemyId, defense) => ({ enemyId, validGrowth: 5, baseLv: [1, 35, 100, 300, 999], hp: [1, 2, 3, 4, 5, 0], defense, attack: [1, 2, 3, 4, 5, 0] });
const rows = [row(10071, [1100, 1300, 1500, 7350, 36750, 0]), row(1023, [800, 1000, 1200, 9500, 35250, 0]), row(1, [1, 2, 3, 4, 20, 0])];
assert.deepStrictEqual(enemyOriginalFix(rows), [10071, 1023]);
assert.deepStrictEqual(rows[0].defense, [1100, 1300, 1500, 7350, 7436, 320004]);
assert.deepStrictEqual(rows[0].hp, [1, 2, 3, 4, 5, 176256000], 'HP up to LV 999 untouched');
assert.deepStrictEqual([rows[0].validGrowth, rows[0].baseLv], [6, [1, 35, 100, 300, 999, 9999]]);
assert.deepStrictEqual(rows[1].hp, [38000, 52000, 250000, 550000, 2040000, 0]);
assert.deepStrictEqual(rows[2].defense, [1, 2, 3, 4, 20, 0], 'other rows untouched');
assert.deepStrictEqual(enemyOriginalFix(rows), [], 'idempotent');
// I-557: the Gigas Shadow of the event quests above LV 999 (row 1021); its HP at LV 1600 in the September 2018 Hades Cup is 11.1 million
// (+551 = HP / 20,000 - 5 in the original video), it was 1.9 million without the LV 9999 values
{
  const g = { enemyId: 1021, validGrowth: 5, baseLv: [1, 35, 100, 300, 999], hp: [28500, 90000, 200000, 160000, 1100000], attack: [1650, 2160, 3430, 7246, 18434], defense: [750, 950, 1150, 6150, 7936] };
  enemyOriginalFix([g]);
  assert.strictEqual(g.validGrowth, 6, 'row 1021 has a sixth level');
  assert.deepStrictEqual(g.hp.slice(0, 5), [28500, 90000, 200000, 160000, 1100000], 'HP up to LV 999 untouched (I-256)');
  const hp = g.hp[4] + (g.hp[5] - g.hp[4]) * (1600 - 999) / 9000;
  assert.strictEqual(Math.ceil(hp / 20000 - 5), 551, `HP ${hp} at LV 1600`);
}
// the served master
const f = path.join(__dirname, 'master_data', 'enemy.json');
if (fs.existsSync(f)) {
  const m = new Map(JSON.parse(fs.readFileSync(f, 'utf8')).map((r) => [r.enemyId, r]));
  for (const [def, ids] of Object.entries(TOP_DEF)) for (const id of ids) {
    assert.ok(m.has(id), `row ${id}`);
    assert.strictEqual(m.get(id).defense[4], Number(def), `${m.get(id).name} ${id}: DEF at LV ${m.get(id).baseLv[4]}`);
  }
  for (const [id, r] of Object.entries(LV9999)) {
    const e = m.get(Number(id));
    assert.strictEqual(e.validGrowth, 6);
    for (const k of ['baseLv', 'exp', 'money', 'lux', 'score', ...Object.keys(r)]) assert.strictEqual(e[k].length, 6, `${id} ${k}`);
    for (const k of Object.keys(r)) assert.strictEqual(e[k][5], r[k]);
  }
  for (const [id, r] of Object.entries(ROWS)) for (const k of Object.keys(r)) assert.deepStrictEqual(m.get(Number(id))[k].slice(0, 5), r[k], `${id} ${k}`);
}
console.log('test-enemy-original-fix: OK');
