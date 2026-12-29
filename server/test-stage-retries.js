'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { Worker, isMainThread, MessageChannel } = require('node:worker_threads');
if (isMainThread) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'stage-retries-'));
  const { port1, port2 } = new MessageChannel();
  const worker = new Worker(__filename, { workerData: { hostedPlayer: true, ranking: port1 }, transferList: [port1],
    env: { ...process.env, KHUX_SAVE: path.join(dir, 'save.json'), KHUX_PARTY_SLOT: '0',
      KHUX_PARTY_DIR: dir, KHUX_LOG_DIR: dir }, stdout: true, stderr: true });
  worker.stdout.resume(); worker.stderr.resume();
  worker.on('exit', status => {
    port2.close();
    fs.rmSync(dir, { recursive: true, force: true });
    assert.equal(status, 0);
    console.log('PASS hosted stage retries, story-only advance, retire, stale stage and fresh starts');
  });
} else {
  const t = require('./server')._test, p = t.player;
  const call = (fn, body) => fn({ writeHead(status) { assert.equal(status, 200); }, end() {} }, body);
  call(t.respondUserCreate, { name: 'Test', unionId: 1 });
  call((res, body) => t.respondParty(res, 'partycreate', body), { name: 'Fixture', agreeType: 1 });
  p.stageScores = Object.fromEntries(require('./master_data/stage.json')
    .filter(r => r.stageKind === 1 && r.id <= 976).map(r => [r.stageId, 0]));
  const start = stageId => call(t.respondStageStart, { stageId, supportUserId: 0, userKeybladeId: 1 });
  const clear = (lux, stageId) => call(t.respondStageClear, { stageId, getPoint: { exp: 0, money: 0, lux, score: 0 },
    getMaterials: [], getEnemyDropItems: [], getTreasures: [], clearMissionIds: [] });
  const scores = () => [p.lux, p.weeklyLux.lux, p.partyLux.credits[1].lux];
  const cases = {};
  start(39157); clear(123);
  assert.deepEqual(scores(), [123, 123, 123]);
  clear(123);
  cases.retry = [...scores(), p.currentStageId, 39158 in p.stageScores];
  clear(0);
  cases.story = [p.currentStageId, 39158 in p.stageScores];
  start(39159);
  call((res, body) => t.respondStageContinue(res, '/stage/retire', body), { burst: 0 });
  clear(11);
  cases.retired = [...scores(), 39159 in p.stageScores];
  start(39159); clear(123, 39157);
  cases.stale = [...scores(), p.stageInProgress];
  clear(7, 39159); clear(123, 39157);
  cases.late = scores();
  start(39157); clear(123);
  cases.replay = scores();
  p.stageSkipTicket = 1;
  call(t.respondStageStart, { stageId: 1010, userKeybladeId: 1, stageSkip: 1 });
  const before = p.lux;
  clear(9);
  assert.deepEqual(scores(), Array(3).fill(before + 9));
  assert.deepEqual(p.weeklyLux.unions, { 1: before + 9 });
  p.freeStone = 100;
  call(t.respondUnionChange, { unionId: 2 });
  assert.equal(p.weeklyLux.lux, 0);
  start(39157); clear(17);
  assert.deepEqual(p.weeklyLux.unions, { 1: before + 9, 2: 17 });
  assert.equal(p.partyLux.credits[1].lux, before + 26);
  assert.equal(p.stageSkipTicket, 0);
  assert.equal(p.stageScores[1010], 0);
  assert.deepEqual(cases, {
    retry: [123, 123, 123, 39157, false], story: [39158, true], retired: [123, 123, 123, false],
    stale: [123, 123, 123, true], late: [130, 130, 130], replay: [253, 253, 253],
  });
}
