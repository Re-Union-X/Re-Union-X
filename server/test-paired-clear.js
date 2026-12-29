// Requires the matching master_data tables.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'paired-clear-'));
const repeat = process.argv[2] === 'retry';
if (!repeat) process.env.KHUX_SAVE = path.join(dir, 'player.json');
process.env.KHUX_MASTER_DIR = path.join(__dirname, 'master_data');
process.env.KHUX_LOG_DIR = dir;
const id = 310000901, multiStageId = 31000009;
const memberList = [{ userId: 2, totalDamage: 500, rescueCount: 0 },
  { userId: 1, totalDamage: 100, rescueCount: 0 }];
const quiet = console.log;
try {
  console.log = () => {};
  const t = require('./server')._test, player = t.player;
  const saved = () => JSON.parse(fs.readFileSync(process.env.KHUX_SAVE));
  const clear = (members = memberList, extra = {}) => {
    let reply;
    t.respondMultiClear({ writeHead() {}, end(b) { reply = JSON.parse(String(b)); } }, {
      memberList: members, timeMissions: [{ id }, { id }, { id: id + 1 }],
      getEnemyDropItems: [], getPoint: { lux: 0, money: 0 }, ...extra,
    });
    assert.equal(reply.userData.userPoint.multiPoint, player.multiPoint);
    return reply;
  };
  if (repeat) {
    assert.equal(player.multiRoom.cleared, true);
    const balance = player.multiPoint;
    assert.deepEqual(clear().clearTimeMissionIds, []);
    assert.equal(saved().multiPoint, balance);
    assert.equal(player.multiPoint, balance);
  } else {
    t.multiPoiFor(multiStageId);
    player.multiPoint = 0;
    const room = { roomId: 7, multiStageId, multiId: 17062289, timeMissionIds: [id], cleared: false };
    process.env.KHUX_PARTY_DIR = dir;
    process.env.KHUX_PARTY_SLOT = '0';
    player.multiRoom = { ...room, partyActor: 1 };
    assert.deepEqual(clear().clearTimeMissionIds, [id]);
    assert.equal(player.multiPoint, 1900, '1000 completion + 200 no support + 200 second + 500 mission');
    assert.equal(saved().multiPoint, 1900);
    clear();
    assert.equal(player.multiPoint, 1900);
    assert.equal(spawnSync(process.execPath, [__filename, 'retry'], { stdio: 'inherit' }).status, 0);
    player.multiRoom = { ...room, roomId: 8 };
    clear();
    assert.equal(player.multiPoint, 1900, 'retry cannot claim a replacement room');
    assert.equal(player.multiRoom.cleared, false);
    player.multiRoom.partyActor = 2;
    clear();
    assert.equal(player.multiRoom.cleared, false, 'wrong local actor');
    process.env.KHUX_PARTY_SLOT = '1';
    for (const members of [null, [], [memberList[0]], [memberList[0], memberList[0]]]) {
      clear(members);
      assert.equal(player.multiRoom.cleared, false);
    }
    clear(memberList, { multiRoomId: 7 });
    assert.equal(player.multiRoom.cleared, false);
    player.enemyDrops = { stageId: multiStageId, types: { 8: [32], 14: [32] } };
    clear([...memberList].reverse(), { getEnemyDropItems: [8, 14] });
    assert.equal(saved().multiPoint, 1900 + 2000 + 60, 'MVP plus separate enemy drops');
    clear();
    assert.equal(player.multiPoint, 3960);
    quiet('PASS paired native rewards, filtered missions, stage drops, retries and restart');
  }
} finally {
  console.log = quiet;
  fs.rmSync(dir, { recursive: true, force: true });
}
