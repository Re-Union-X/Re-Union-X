// I-506: gauge cost and variable power of the special attacks after version 2.3.1 (burst-original-fix.js), in the module and in the
// local master when there is one.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { originalFix, GAUGE, ROWS } = require('./burst-original-fix');
const rows = [{ burstId: 10476, gauge: 3 }, { burstId: 10496, gauge: 2, sp1: 13000 }, { burstId: 1, gauge: 3 }];
assert.deepStrictEqual(originalFix(rows), [10476, 10496]);
assert.deepStrictEqual([rows[0].gauge, rows[1].gauge, rows[1].sp1, rows[2].gauge], [0, 2, 18000, 3]);
assert.deepStrictEqual(originalFix(rows), [], 'a second run changes nothing');
// I-545: the text says as many hits as the attack gives (Goofy Ver. A, Yuna, Donald Ver. A, Wakka at 1★ and 2★)
const NUMBER = /^Deals (\d+) (moderately|extremely|slightly) powerful hits\.$/;
for (const [id, n] of [[10091, 2], [10092, 2], [10121, 2], [10122, 2], [10141, 2], [10142, 2], [10081, 3], [10082, 3]]) {
  assert.strictEqual(Number(NUMBER.exec((ROWS[id] || {}).description)?.[1]), n, `burst ${id}: ${n} hits in the text`);
}
const ids = Object.values(GAUGE).flat();
assert.strictEqual(new Set(ids).size, ids.length);
const file = path.join(__dirname, 'master_data', 'burst.json');
if (fs.existsSync(file)) {
  const live = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok([...ids, ...Object.keys(ROWS).map(Number)].every((id) => live.some((b) => b.burstId === id)), 'every row in the master');
  const wrong = live.filter((b) => /^Deals an? .*powerful hit\.$/.test(b.description) && b.hitCount > 1).map((b) => b.burstId);
  assert.deepStrictEqual(wrong, [], 'attacks of several hits described as one (I-545)');
  assert.deepStrictEqual(originalFix(live), [], 'master_data/burst.json: run node server/burst-original-fix.js');
}
console.log('test-burst-original-fix: OK');
