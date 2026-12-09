// I-164: the Moogle Shop list follows the player's story week and opens at story quest 881 (Version 3.4.0, 2019-09-19).
//   node server/test-moogleshop-window.js
'use strict';
const assert = require('assert');
const { listed, OPEN_QUEST } = require('./moogleshop-window');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const rows = [{ moogleshopId: 1 }, { moogleshopId: 2 }, { moogleshopId: 3 }, { moogleshopId: 4 }];
const w = new Map([[1, ['2019-09-19', '2099-12-31']], [2, ['2020-02-17', '2020-02-23']], [3, ['2021-06-09', '2099-12-31']]]);
const ids = (r) => r.map((x) => x.moogleshopId);

run('open_quest_is_881', () => assert.strictEqual(OPEN_QUEST, 881));
run('closed_before_881', () => assert.deepStrictEqual(listed(rows, w, 880, { from: '2019-09-19', to: '2019-09-25' }), []));
run('opening_week', () => assert.deepStrictEqual(ids(listed(rows, w, 881, { from: '2019-09-19', to: '2019-09-25' })), [1, 4]));
run('universal_after_story', () => {
  assert.ok(ids(listed(rows, w, 979, { from: '2021-06-09', to: '2021-06-15' })).includes(3));
  assert.ok(!ids(listed(rows, w, 978, { from: '2021-04-30', to: '2021-05-06' })).includes(3));
});
run('overlap_inclusive', () => {
  const e = new Map([[1, ['2020-02-10', '2020-02-17']], [2, ['2020-02-23', '2020-03-01']]]);
  assert.deepStrictEqual(ids(listed(rows.slice(0, 2), e, 900, { from: '2020-02-17', to: '2020-02-23' })), [1, 2]);
});
run('no_window_listed', () => assert.deepStrictEqual(ids(listed([{ moogleshopId: 9 }], new Map(), 881, { from: '2019-09-19', to: '2019-09-25' })), [9]));
run('vip_rows', () => {
  // I-164: 'only' = the weekly VIP benefit is needed, 'not' = only without it (the original non-WJE single purchase)
  const v = new Map([[1, ['2020-08-31', '2020-09-06', 'only']], [2, ['2020-08-31', '2020-09-06', 'not']], [3, ['2020-08-31', '2020-09-06']]]);
  const wk = { from: '2020-08-31', to: '2020-09-06' };
  assert.deepStrictEqual(ids(listed(rows.slice(0, 3), v, 935, wk, false)), [2, 3]);
  assert.deepStrictEqual(ids(listed(rows.slice(0, 3), v, 935, wk, true)), [1, 3]);
});

if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
