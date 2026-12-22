// I-446: «5★ Evolve Medals: Speed» gave 5 + 5 Medals, its 4★ quest 10 + 10 (half the enemies). User 22-12: more drops, same map.
// The two reward rows of the series hold a second position (the same Medal x2) that only the 5★ quest drops: 15 + 15, as the 5★
// quests of Power and Magic. The client shows the amounts of its reward table, so what is shown is what is paid.
//   node server/test-special-bonus-drops.js   (needs a master made after the change)
'use strict';
const assert = require('assert');
const os = require('os');
const path = require('path');
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-bonus-drops-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const reward = new Map(require('./master_data/reward.json').map((r) => [r.rewardId, r]));
const pays = (stageId) => {
  const poi = t.STAGE_POI[stageId], rows = new Map(poi.enemies.map((e) => [e.uid, e.reward])), sum = {};
  t.player.currentStageId = stageId;
  for (const d of t.stageEnemyDrops(stageId, () => 0.5)) {
    const row = reward.get(rows.get(d.uniqueEnemyId));
    if (row) d.dropItemTypeIds.forEach((ty, i) => { if (ty === 3) sum[row.id[i]] = (sum[row.id[i]] || 0) + row.num[i]; });
  }
  return sum;
};
assert.deepStrictEqual(pays(970551), { 90104: 15, 90105: 15 }, '5★ Speed');
assert.deepStrictEqual(pays(970550), { 90104: 10, 90105: 10 }, '4★ Speed unchanged');
assert.deepStrictEqual(pays(970531), { 90094: 15, 90095: 15 }, '5★ Power unchanged');
assert.deepStrictEqual(pays(970541), { 90114: 15, 90115: 15 }, '5★ Magic unchanged');
// the details page: x3 for the 5★ quest, x1 for the 4★ one
const pages = require('./special-pages');
const html = pages.detailPage(require('./game_data/special.json'), 7055, { period: 1, periods: require('./special').PERIODS, weekday: 'Mon',
  names: pages.buildNames((n) => require(`./master_data/${n}.json`)) });
const amounts = html.split('5★ Evolve Medals: Speed').pop();
assert.ok(/x3/.test(amounts) && !/x1</.test(amounts.split('Drops')[1] || ''), 'page: x3 on the 5★ quest');
assert.ok(/x1</.test(html.split('4★ Evolve Medals: Speed').pop().split('5★ Evolve Medals: Speed')[0]), 'page: x1 on the 4★ quest');
log('OK: bonus drops');
