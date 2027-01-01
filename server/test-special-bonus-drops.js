// I-446: «5★ Evolve Medals: Speed» gave 5 + 5 Medals, its 4★ quest 10 + 10 (half the enemies). User 22-12: more drops, same map.
// The reward row of the 5★ quest gives 3 of its Medal: 30 in all, as the 5★ quests of Power and Magic. The client shows the amounts of its reward table, so what is shown is what is paid.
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
// I-490: each quest of a series drops its own Medals (khuxwiki, page of the quest), no longer all those of the series
const only = (stageId, ids, n) => {
  const p = pays(stageId);
  assert.deepStrictEqual(Object.keys(p).map(Number), ids, `quest ${stageId}: ${JSON.stringify(p)}`);
  if (n) assert.equal(Object.values(p).reduce((a, b) => a + b, 0), n, `quest ${stageId}: amount`);
};
// 01-01-2027 (RedeemedRiku): one position per reward row, or the client lists the same Medal on two lines
for (const stageId of [970550, 970551]) for (const e of t.STAGE_POI[stageId].enemies) {
  const row = reward.get(e.reward);
  if (row) assert.equal(new Set(row.type.map((ty, i) => `${ty}:${row.id[i]}`)).size, row.type.length, `quest ${stageId}: reward ${e.reward} lists an item twice`);
}
only(970551, [90105], 30); // 5★ Speed: as many as Power and Magic (I-446)
only(970550, [90104], 20);
only(970531, [90095], 30);
only(970541, [90115], 30);
only(970530, [90094]); only(970540, [90114]);
only(970560, [90081]); only(970561, [90082]); only(970562, [90083]); // Cheshire Cat, Merlin, Fairy Godmother
only(970570, [90084]); only(970571, [90085]); // Yen Sid, Fantasia Mickey A
only(970580, [90011, 90013]); only(970581, [90011, 90013, 90015]); only(970582, [90011, 90013, 90015, 90016]); // Moogle 1-3★, 1-5★, 1-6★
// the details page: x3 for the 5★ quest, x1 for the 4★ one
const pages = require('./special-pages');
const html = pages.detailPage(require('./game_data/special.json'), 7055, { period: 1, periods: require('./special').PERIODS, weekday: 'Mon',
  names: pages.buildNames((n) => require(`./master_data/${n}.json`)) });
const amounts = html.split('5★ Evolve Medals: Speed').pop();
assert.ok(/x3/.test(amounts) && !/x1</.test(amounts.split('Drops')[1] || ''), 'page: x3 on the 5★ quest');
assert.ok(/x1</.test(html.split('4★ Evolve Medals: Speed').pop().split('5★ Evolve Medals: Speed')[0]), 'page: x1 on the 4★ quest');
log('OK: bonus drops');
