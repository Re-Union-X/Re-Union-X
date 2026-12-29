'use strict';
const assert = require('node:assert/strict');
const { once, EventEmitter } = require('node:events');
const { Worker, parentPort, workerData, MessageChannel } = require('node:worker_threads');
const fs = require('node:fs');
const path = require('node:path');

function servedChecks(t) {
  const index = t.raidIndex();
  const { questApAt } = require('./routes-raid');
  const enemies = require('./master_data/raidEnemy.json');
  const prizes = require('./master_data/raidReward.json');
  // Date-independent checks against the shipped playable rows. The individual
  // coins use slot one. Random replacements still use the row odds in play.
  const cases = [
    [980379, 371794, 5, [40, 10, 10]],
    [980400, 6711039, 5, [40, 10, 10]],
    [980008, 26153846, 5, [40, 10, 10]],
    [980064, 150000000, 90, [120, 30, 30]],
    [980299, 999999999999, 90, [240, 90, 90]],
  ];
  const monday = Date.UTC(2026, 11, 28, 18);
  for (const [stageId, hp, cost, amounts] of cases) {
    const entry = index.entries.find(e => e.stageId === stageId);
    assert.ok(entry.available);
    assert.equal(questApAt(entry, monday), cost);
    assert.equal(questApAt(entry, monday - 86400000), 0);
    assert.equal(entry.useAp, 10);
    const enemy = enemies.find(e => e.raidEnemyId === entry.enemyId);
    assert.equal(enemy.hp[0], hp);
    const rows = [enemy.rewardId, enemy.mvpRewardId, enemy.destroyAllRewardId]
      .map(ids => prizes.find(r => r.raidRewardId === ids[0]));
    assert.deepEqual(rows.map(r => r.num[0]), amounts);
    assert.ok(rows.every(r => r.type[0] === 16));
  }
  // Census arrays describe the original event. The deck, the quest top
  // and the debit use different fields under the served weekday override.
  const weekly = index.entries.find(e => e.stageId === 980008);
  const cash = index.entries.find(e => e.stageId === 980379);
  const tiers = index.entries.filter(e => e.censusId === 'WW-E37768-1' && e.available);
  assert.deepEqual(tiers.map(e => e.stageId), [980400, 980401, 980402]);
  assert.deepEqual(cash.questAp, [5]);
  for (const e of [...tiers, weekly]) assert.deepEqual(e.questAp, [0]);
  for (const e of [...tiers, weekly, cash]) {
    const stage = t.masterRows('stage').find(s => s.stageId === e.stageId);
    assert.equal(stage.useAp, 5, 'weekday master display');
    const costs = [monday, monday - 86400000].map(ms => questApAt(e, ms));
    assert.deepEqual(costs, [5, 0], 'weekday charge and Sunday offer');
    assert.equal(e.useAp, 10, 'boss attempts use their own AP');
  }
  const finder = index.entries.find(e => e.stageId === 980400);
  assert.deepEqual(finder.levelDrops.map(d => d.level), [31, 71]);
  const story = index.story.bosses.find(b => b.stageId === 980429);
  const body = enemies.find(e => e.raidEnemyId === story.enemyId);
  assert.equal(body.hp[0], 8000);
  const rare = prizes.find(r => r.raidRewardId === body.destroyAllRewardId[0]);
  assert.deepEqual(rare.type.slice(0, rare.validReward), [3, 5]);
}

function game() {
  const server = require('./server'), t = server._test;
  const player = t.player;
  const epic = t.raidIndex().entries.find(e => e.stageId === 980299);
  let http;
  server.start((kind, service) => { if (kind === 'http') http = service; });
  function supports(res) {
    const req = Object.assign(new EventEmitter(), { url: '/stage/support/list', headers: {}, method: 'GET' });
    http.emit('request', req, res);
    req.emit('end');
  }
  function call(fn, body) {
    let out;
    fn({ writeHead(status) { assert.equal(status, 200); }, end(bytes) { out = JSON.parse(bytes); } }, body);
    return out;
  }
  if (!player.created) call(t.respondUserCreate, { name: 'Fixture ' + workerData.slot, unionId: 1 });
  if (!workerData.slot) servedChecks(t);
  const entry = t.raidIndex().entries.find(e => e.stageId === 980064);
  assert.equal(entry.key, 'WW-W-2019-10-07/Beginner');
  // One served weekly row in each character's actual Shop week.
  const week = t.storyCtx();
  Object.assign(entry, { start: week.shopFrom, end: week.shopTo });
  t.raidIndex().entries = [entry];
  const api = t.raid();
  parentPort.on('message', ({ op, payload }) => {
    if (op === 'epic') {
      Object.assign(entry, epic, { start: week.shopFrom, end: week.shopTo });
      return parentPort.postMessage({ data: { available: entry.available } });
    }
    if (op === 'spawn') player.ap = 100;
    if (op === 'spawn') api.onStageClear(entry.stageId, { raidPoint: 9000 });
    if (op === 'story') {
      const quest = t.masterRows('stage').find(s => s.stageKind === 1 && s.id === 24);
      api.onStageClear(quest.stageId, { raidPoint: 0 });
      return parentPort.postMessage({ data: call(api.list) });
    }
    if (op === 'share') {
      player.supportUserMedalId = workerData.slot + 2;
      call(t.respondStageStart, { stageId: 1010, supportUserId: 0, userKeybladeId: 1 });
      return parentPort.postMessage({ data: { selected: player.supportUserMedalId } });
    }
    if (op === 'support') {
      return parentPort.postMessage({ data: call(supports).supportUsers.map(u => u.supportUserId) });
    }
    if (op === 'board') {
      const request = { sphereBoardId: entry.sphereBoardIds[0], releaseMasuId: 1 };
      const output = call(t.respondSphereUpdate, request);
      const board = output.userSphere.userSphereDatas.find(b => b.sphereBoardId === request.sphereBoardId);
      return parentPort.postMessage({ data: {
        unlock: board?.unlockMasuIds, balance: output.userData.userPoint.raidSpherePoint,
      } });
    }
    const data = call(api[op === 'spawn' ? 'list' : op], payload);
    parentPort.postMessage({ data });
  });
}
async function largeTotals(finder, helper, profiles) {
  const balances = file => {
    const p = JSON.parse(fs.readFileSync(file));
    return [p.lux, p.weeklyLux?.lux || 0, p.partyLux?.credits?.[1]?.lux || 0, p.weeklyLux?.unions?.[p.unionId] || 0];
  };
  const read = () => profiles.map(balances);
  const prior = read();
  await Promise.all([finder('epic'), helper('epic')]);
  const body = (await finder('spawn')).data.selfRaid.raid;
  const hp = 999999999999, removed = 8000000001, earned = 4500000003;
  assert.equal(body.parts[0].hp, hp);
  const { raidId } = body, request = { raidId };
  await finder('start', request);
  await finder('clear', { parts: [], getPoint: { lux: 0 } });
  assert.equal((await helper('start', request)).data.raid.parts[0].hp, hp);
  const blow = { parts: [{ partsId: body.parts[0].partsId, hp: hp - removed, damage: removed }],
    getPoint: { lux: earned } };
  const out = (await helper('clear', blow)).data;
  assert.ok([earned, 2 * earned].includes(out.getLux));
  const expected = prior[1].map(value => value + out.getLux);
  assert.equal(out.userData.userPoint.lux, expected[0]);
  assert.deepEqual(read(), [prior[0], expected]);
  assert.equal((await finder('list')).data.selfRaid.raid.parts[0].hp, hp - removed);
  assert.equal((await helper('member', request)).data.cooperators.find(m => m.user.userId === 2).damage, removed);
  assert.equal((await helper('clear', blow)).data.getLux, 0);
  assert.deepEqual(read(), [prior[0], expected], 'no replay or credit transferred to the finder');
}
async function exercise() {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'raids-'));
  const profiles = [0, 1].map(i => path.join(dir, 'fixture-' + i));
  profiles.forEach(p => fs.writeFileSync(p, '{"created":false}'));
  require('./test-fixtures/lobby-party')(dir)('synthetic', 33);
  const partyFile = path.join(dir, 'party-0.json');
  const party = JSON.parse(fs.readFileSync(partyFile));
  fs.writeFileSync(partyFile, JSON.stringify({ ...party, createdAt: 42 }));
  let workers = [];
  async function stop() { await Promise.all(workers.map(w => w.terminate())); }
  function open() {
    const raids = require('./raid-store').hosted(profiles);
    const { port1, port2 } = new MessageChannel();
    const board = new MessageChannel();
    const standings = [board.port1, board.port2];
    workers = [port1, port2].map((support, slot) => new Worker(__filename, {
      workerData: { hostedPlayer: true, raids, slot, support, ranking: standings[slot] }, transferList: [support, standings[slot]],
      stdout: true, stderr: true, env: { ...process.env, KHUX_SAVE: profiles[slot], KHUX_PARTY_DIR: dir,
        KHUX_PARTY_SLOT: String(slot), KHUX_LOG_DIR: path.join(dir, 'logs-' + slot) },
    }));
    return workers.map(w => {
      w.stdout.resume();
      w.stderr.resume();
      return async (op, payload) => {
        w.postMessage({ op, payload });
        for (;;) {
          const [message] = await once(w, 'message');
          if (message.data) return message;
        }
      };
    });
  }
  try {
    let [leader, guest] = open();
    const request = (await leader('spawn')).data.selfRaid.raid;
    assert.equal(request.parts[0].hp, 150000000);
    const { raidId } = request;
    await leader('start', { raidId, userKeybladeId: 1 });
    await leader('clear', { parts: [], getPoint: { lux: 0 } });
    assert.equal((await guest('list')).data.raids[0].raid.raidId, raidId);
    assert.equal((await guest('start', { raidId })).data.raid.useAp, 10);
    await guest('clear', { parts: [{ partsId: request.parts[0].partsId, hp: 0 }], getPoint: { lux: 100 } });
    await stop();
    [leader, guest] = open();
    const balances = [];
    for (const call of [leader, guest]) {
      const result = await call('reward');
      assert.equal(result.data.raidRewards[0].raidId, raidId);
      const coins = result.data.userData.userPoint.raidSpherePoint;
      assert.ok([150, 210].includes(coins));
      balances.push(coins);
      assert.equal((await call('reward')).data.raidRewards.length, 0);
    }
    const purchase = await guest('board');
    assert.deepEqual(purchase.data, { unlock: [1], balance: balances[1] - 100 });
    assert.deepEqual(await guest('board'), purchase, 'the helper spends only once');
    assert.equal((await leader('reward')).data.userData.userPoint.raidSpherePoint, balances[0]);
    const reverse = (await guest('spawn')).data.selfRaid.raid;
    await guest('start', { raidId: reverse.raidId });
    await guest('clear', { parts: [], getPoint: { lux: 0 } });
    assert.equal((await leader('list')).data.raids[0].discoverer.userId, 2);
    const both = await Promise.all([leader, guest].map(call => call('start', { raidId: reverse.raidId })));
    assert.deepEqual(both.map(r => r.data.discovererUserId), [2, 2]);
    const clear = { parts: [{ partsId: reverse.parts[0].partsId, hp: 50000000 }], getPoint: { lux: 1 } };
    const clears = await Promise.all([leader('clear', clear), guest('clear', clear)]);
    assert.deepEqual(clears.map(r => r.data.raidTimeStatus).sort(), [1, 3]);
    for (const call of [leader, guest]) {
      assert.equal((await call('reward')).data.raidRewards.length, 1);
      assert.equal((await call('reward')).data.raidRewards.length, 0);
    }
    await Promise.all([leader('share'), guest('share')]);
    const target = (await leader('story')).data.selfRaid.raid;
    assert.equal(target.parts[0].hp, 12000, 'Story 24');
    assert.equal((await leader('start', { raidId: target.raidId })).data.raid.useAp, 0);
    await leader('clear', { parts: [], getPoint: { lux: 0 } });
    assert.ok((await guest('list')).data.raids.find(r => r.raid.raidId === target.raidId));
    assert.deepEqual((await guest('support')).data, [1, 2]);
    const aided = await guest('start', { raidId: target.raidId, supportUserId: 1, userKeybladeId: 1 });
    assert.equal(aided.data.raid.useAp, 10);
    assert.equal(aided.data.supportUsers[0].supportUserId, 1);
    assert.equal(aided.data.supportUsers[0].userMedal.userMedalId, 2);
    await guest('clear', { parts: [{ partsId: target.parts[0].partsId, hp: 0 }], getPoint: { lux: 1 } });
    assert.equal((await leader('member', { raidId: target.raidId })).data.mvpUserId, 2);
    await largeTotals(leader, guest, profiles);
  } finally {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (parentPort) game();
else exercise().then(() => console.log('PASS hosted raid across two character workers and reload'));
