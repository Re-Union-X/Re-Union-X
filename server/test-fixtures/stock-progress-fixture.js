'use strict';
// Test-only stage outcomes, through the same fixture API as the stock skip tests.
// The originals still serve every HTTP request and own the reads and writes.
const t = require('../server')._test;
const { progress } = require('node:worker_threads').workerData;
function call(fn, body) {
  fn({ writeHead(status) { if (status !== 200) throw Error('fixture failed'); }, end() {} }, body);
}
if (!t.player.created) call(t.respondUserCreate, { name: t.player.name, unionId: 1 });
progress.on('message', ({ stageId, lux, retry, party }) => {
  if (party === 'join') {
    const result = require('../party-membership').apply({ player: t.player,
      selfElement: () => ({ userName: t.player.name }) }, { partyId: 1 }, '2026-12-28 08:00:00');
    if (result.failedStatus) throw Error('test join failed');
    return progress.postMessage('joined');
  }
  if (party) {
    call((res, body) => t.respondParty(res, party, body), { name: 'Test Group', agreeType: 1 });
    return progress.postMessage('done');
  }
  if (!retry) call(t.respondStageStart, { stageId, supportUserId: 0, userKeybladeId: 1 });
  call(t.respondStageClear, { getPoint: { exp: 0, money: 0, lux, score: 0 },
    getMaterials: [], getEnemyDropItems: [], getTreasures: [], clearMissionIds: [] });
  progress.postMessage(t.player.lux);
});
progress.unref();
