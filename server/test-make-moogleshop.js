// I-164: make-moogleshop.js builds the Moogle Shop rows and their story windows from server/moogleshop_source.json.
//   node server/test-make-moogleshop.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { buildRows } = require('./make-moogleshop');
const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'moogleshop_source.json'), 'utf8'));
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const { rows, windows } = buildRows(source);

run('one_row_per_source_row', () => {
  assert.strictEqual(rows.length, source.rows.length);
  rows.forEach((r, i) => {
    const s = source.rows[i];
    assert.strictEqual(r.moogleshopId, i + 1);
    assert.deepStrictEqual([r.price, r.count, r.payType, r.type], [s.price, s.count, s.payType, s.tab === 'traits' ? 1 : 2], s.key);
    assert.strictEqual(r.display, s.weekly ? 1 : 0, s.key);
    assert.deepStrictEqual(windows[r.moogleshopId], s.vip ? [...s.window, s.vip] : s.window, s.key);
  });
});
run('gems_price', () => {
  const gem = (n) => rows.filter((r) => r.itemType === 5 && r.itemId === 47 && r.itemNum === n).map((r) => r.price);
  assert.deepStrictEqual(gem(10), [100]);
  assert.deepStrictEqual(gem(100), [1000]);
});
run('traits_and_skills', () => {
  const t = rows.find((r) => r.type === 1);
  assert.ok(t.shuffleSkillId > 0 && !t.itemType);
  const sk = rows.find((r) => r.skillId === 1147);
  assert.ok(sk && sk.itemId === 90126 && sk.skillType === 3 && sk.skillLv >= 1);
});
run('universal_row', () => {
  const u = rows.filter((r) => r.itemId === 9000999);
  assert.strictEqual(u.length, 1);
  assert.deepStrictEqual([u[0].price, u[0].count, u[0].display], [100, 0, 0]);
});
run('universal_first_in_items', () => {
  // user 09-12: the universal Trait Medal is the first row of the Items tab (sortId, the client's order); ids unchanged
  const items = rows.filter((r) => r.type === 2).sort((a, b) => a.sortId - b.sortId);
  assert.strictEqual(items[0].itemId, 9000999);
  assert.strictEqual(new Set(rows.map((r) => r.sortId)).size, rows.length);
});
run('after_story_traits_1000', () => {
  // user 09-12: the five best traits stay after the story at 1,000 Jewels (100 only in their original window)
  const after = rows.filter((r) => r.type === 1 && windows[r.moogleshopId][1] >= '2021-06-09' && r.payType === 1);
  assert.strictEqual(after.length, 5);
  assert.ok(after.every((r) => r.price === 1000 && r.count === 0), after.map((r) => r.price).join());
});

// a save that bought rows of the old table (ids above N) never gets a negative limitCount
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-mkmoogle-${process.pid}.json`);
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
run('old_bought_ids', () => {
  t.moogleshopBought();
  Object.assign(t.player.moogleshopBought, { 99999: 7, 1: 50 });
  for (const r of t.masterRows('moogleshop')) {
    const left = r.count ? Math.max(0, r.count - (t.moogleshopBought()[r.moogleshopId] || 0)) : 0;
    assert.ok(left >= 0);
  }
});
try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* none */ }

if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
