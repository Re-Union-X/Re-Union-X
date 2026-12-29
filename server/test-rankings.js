'use strict';
const assert = require('node:assert/strict');
const { on } = require('node:events');
const { Worker, MessageChannel, isMainThread, workerData, parentPort } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path');

async function session(dir, day, expected) {
  const channel = new MessageChannel();
  const workers = [0, 1].map(slot => {
    const ranking = slot ? channel.port2 : channel.port1;
    return new Worker(__filename, {
      workerData: { hostedPlayer: true, ranking, day, slot }, transferList: [ranking],
      env: { ...process.env, KHUX_PARTY_SLOT: String(slot), KHUX_PARTY_DIR: dir, KHUX_LOG_DIR: dir,
        KHUX_REAL_NOW: '2027-01-' + day + 'T12:00:00Z', KHUX_SAVE: path.join(dir, slot + '.json') },
      stdout: true, stderr: true,
    });
  });
  try {
    await Promise.all(workers.map(async w => {
      w.stdout.resume();
      w.stderr.resume();
      const messages = on(w, 'message');
      for await (const [data] of messages) {
        if (!data.receipt) return assert.deepEqual(data, expected);
      }
      assert.fail('worker exited without results');
    }));
  } finally {
    await Promise.all(workers.map(w => w.terminate()));
  }
}

async function verify() {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ranking-check-'));
  try {
    await session(dir, '01', [1, 2]);
    await session(dir, '02', [1, 2]);
    await session(dir, '04', [1, 2]);
    console.log('PASS two workers restore real scores, previous Union week and kept Coliseum course');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (isMainThread) {
  verify().catch(e => { console.error(e); process.exitCode = 1; });
} else {
  const { day, slot } = workerData;
  const server = require('./server'), t = server._test, p = t.player;
  const call = (fn, body) => fn({ writeHead(code) { assert.equal(code, 200); }, end() {} }, body);
  assert.equal(server.route('/ranking/parade'), 'unionparade');
  if (day === '01') {
    call(t.respondUserCreate, { name: 'Fixture', unionId: slot + 1 });
    p.stageScores = Object.fromEntries(require('./master_data/stage.json')
      .filter(r => r.stageKind === 1 && r.id <= 976).map(r => [r.stageId, 0]));
    p.colosseum = { kept: 800 };
    call(t.respondStageStart, { stageId: 39157, supportUserId: 0, userKeybladeId: 1 });
    call(t.respondStageClear, { stageId: 39157, getPoint: { exp: 0, money: 0, lux: 12 + slot, score: 0 },
      getMaterials: [], getEnemyDropItems: [], getTreasures: [], clearMissionIds: [] });
    const first = { rank: 1, stageCount: 1, stageId: 20150701, userKeybladeId: 1 };
    call(t.colosseum().start, first);
    call(t.colosseum().clear, first);
    call(t.colosseum().clear, first);
  }
  const week = require('./clock').weekIndex(Date.parse(process.env.KHUX_REAL_NOW));
  const limit = Date.now() + 15000;
  function check() {
    assert.equal(p.colosseum.seasons[800].last, 1);
    assert.deepEqual(p.weeklyLux.unions, { [slot + 1]: 12 + slot });
    const results = [];
    t.colosseum().ranking({ writeHead() {}, end(body) {
      results.push(...JSON.parse(body.toString()).colosseumRanking.rankingDatas);
    } }, '/ranking/colosseum');
    if (Date.now() > limit) throw Error('rank projections did not converge');
    if (results.length !== 2) return setTimeout(check, 20);
    const completed = [];
    t.respondUnionParade({ writeHead() {}, end(body) {
      completed.push(...JSON.parse(body.toString()).unionParade.rankingUnionResult);
    } });
    if (day === '04') {
      assert.equal(p.weeklyLux.period, week - 1);
      assert.deepEqual(completed.map(r => [r.unionId, r.lux, r.rank]),
        [[2, 13, 1], [1, 12, 2], [3, 0, 3], [4, 0, 3], [5, 0, 3]]);
    } else {
      assert.equal(p.weeklyLux.period, week);
      assert.deepEqual(completed, []);
    }
    const request = Object.assign(new (require('node:events').EventEmitter)(), {
      url: '/web/notices', headers: {}, method: 'GET',
    });
    let page;
    t.handler('http')(request, { writeHead(code) { assert.equal(code, 200); }, end(data) { page = data.toString(); } });
    request.emit('end');
    const card = page.split('data-s="union-lux"')[1].split('class="bar"')[0].replace(/<[^>]+>/g, ' ');
    const headings = day === '04' ? /This week.*No Lux earned.*Last week/ : /This week.*2026-12-28.*2027-01-03/;
    assert.match(card, headings);
    assert.match(card, /1 +Anguis +13 Lux.*2 +Ursus +12 Lux.*T3 +Unicornis +0 Lux.*T3 +Vulpes +0 Lux.*T3 +Leopardus +0 Lux/);
    const parity = results.map(row => row.userData.user.userId).sort();
    assert.deepEqual(parity, [1, 2]);
    assert.ok(results.every(row => row.userMedals && row.userKeyblade && row.userColosseum.userStageTotalCount === 1));
    const rank = results.find(row => row.userData.user.userId === slot + 1).rank;
    assert.equal(t.colosseum().shownRankNow(), rank);
    function profile() {
      let response;
      t.respondUserProfile({ writeHead() {}, end(data) { response = JSON.parse(data.toString()); } });
      assert.deepEqual(response.userPvpRanking, { rank: 0, class: 0, point: 0 });
      return response.userColosseumRanking;
    }
    assert.deepEqual(profile(), { colosseumStageId: 800, colosseumStatus: 2, rank,
      userColosseum: { userRank: 1, userStageCount: 1, userStageTotalCount: 1 } });
    p.colosseum.kept = 900;
    const unseen = profile();
    assert.equal(unseen.rank, 0);
    assert.equal(unseen.colosseumStatus, 1);
    assert.equal(unseen.colosseumStageId, 900);
    assert.equal(unseen.userColosseum.userStageTotalCount, 0);
    p.colosseum.kept = 800;
    assert.equal(profile().rank, rank);
    parentPort.postMessage(parity);
  }
  check();
}
