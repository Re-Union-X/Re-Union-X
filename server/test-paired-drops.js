// Requires the matching master_data tables.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { makeMulti } = require('./multi');
const lobby = require('./party-lobby');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'room-drops-'));
const random = Math.random, log = console.log;
try {
  process.env.KHUX_PARTY_DIR = process.env.KHUX_LOG_DIR = dir;
  process.env.KHUX_MASTER_DIR = path.join(__dirname, 'master_data');
  process.env.KHUX_SAVE = path.join(dir, 'player.json');
  require('./test-fixtures/lobby-party')(dir)('pair', 5);
  console.log = () => {};
  const t = require('./server')._test, p = t.player;
  const stage = 31000600, row = { multiId: 7, start: '2020-01-01 00:00:00', end: '2020-01-07 23:00:00',
    stageStartId: [stage], stageEndId: [stage], weight: [1] };
  const event = { eventKey: 'spring', rows: [row] };
  let rolls = 0;
  const api = makeMulti({
    player: p, ret: () => ({}), send: (_, status, body) => ({ status, body }),
    schedule: () => ({ events: [event] }), serverTime: () => '2020-01-03 12:00:00',
    masterRows: t.masterRows, rnd: () => 0, savePlayer() {},
    stageEnemyDrops: t.multiEnemyDrops,
    rollPartyEnemies(id) { rolls++; t.multiPoiFor(id); return t.stageEnemyDrops(id); },
  });
  const slot = i => { process.env.KHUX_PARTY_SLOT = String(i); };
  function ready() {
    const current = api.current();
    for (const i of [0, 1]) {
      slot(i);
      lobby.change(current, lobby.state(current).scope, 'ready');
    }
  }
  function create(i, rng) {
    slot(i);
    p.steal = { stageId: stage, uid: 14, mult: 2 };
    Math.random = rng;
    const r = api.respond('multicreate', {}, { multiId: 7, enemyDrops: [] });
    Math.random = random;
    return r;
  }
  ready();
  let draw = 0;
  const host = create(0, () => ++draw % 2 ? 0.99 : 0);
  const guest = create(1, () => 0.99);
  assert.equal(host.status, 200);
  assert.equal(guest.status, 200);
  const shown = host.body.userEnemyDropItems;
  assert.deepEqual(shown.find(x => x.uniqueEnemyId === 14).dropItemTypeIds, [32, 0, 32]);
  assert.deepEqual(p.enemyDrops.types[14], [32, 0, 32], 'guest must settle the displayed host positions');
  assert.deepEqual(guest.body.userEnemyDropItems, shown);
  assert.equal(p.steal, null);
  assert.equal(rolls, 1);
  p.multiRoom.partyActor = 2;
  p.multiPoint = 0;
  const clear = () => t.respondMultiClear({ writeHead() {}, end() {} }, {
    memberList: [{ userId: 1, totalDamage: 5 }, { userId: 2, totalDamage: 7 }],
    getEnemyDropItems: [2, 14], getPoint: { lux: 0, money: 0 },
  });
  clear();
  assert.equal(p.multiPoint, 400 + 10 + 30 + 2000 + 3000, 'only collected positions pay');
  clear();
  assert.equal(p.multiPoint, 5440);
  ready();
  assert.equal(create(1, random).status, 409, 'old host ticket cannot supply a new guest');
  assert.equal(create(0, () => 0.99).status, 200);
  assert.equal(create(1, () => 0).status, 200);
  assert.equal(rolls, 2);
  assert.deepEqual(p.enemyDrops.types[14], [32], 'new room, fresh roll');
  log('PASS paired room rolls once, guest pickup positions, retry, fresh reservation and stale refusal');
} finally {
  Math.random = random;
  console.log = log;
  fs.rmSync(dir, { recursive: true, force: true });
}
