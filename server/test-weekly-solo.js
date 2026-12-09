// I-164 (user 09-12): the Weekly Missions were party totals (notice 34271, khuxwiki «Mission»: «a party total of», parties of up
// to 30); our party is one player, so the targets are solo ones: Raid Boss 1/5/15, Lux 0.5M/5M/10M/30M, Union Cross 4/8/16.
//   node server/test-weekly-solo.js [master folder]
'use strict';
const assert = require('assert');
const path = require('path');

const dir = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const rows = require(path.join(dir, 'mission.json'));
const WANT = { 1: 1, 2: 5, 3: 15, 4: 500000, 5: 5000000, 6: 10000000, 7: 30000000, 8: 4, 9: 8, 10: 16 };
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

for (const base of [3000, 3010]) {
  run(`series_${base}`, () => {
    for (const [k, n] of Object.entries(WANT)) {
      const r = rows.find((x) => x.id === base + Number(k));
      assert.ok(r, `row ${base + Number(k)}`);
      assert.deepStrictEqual(r.targetNum, [n], `${r.id} ${r.targetNum}`);
      assert.ok(!/party total/.test(r.missionName) && r.missionName.includes(String(n)), `${r.id} ${r.missionName}`);
      assert.strictEqual(r.itemNum, 100, `${r.id} reward`);
    }
  });
}
run('vip_coin_rows_unchanged', () => {
  for (const id of [3030, 3031]) assert.deepStrictEqual(rows.find((x) => x.id === id).targetNum, [10]);
});
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
