'use strict';
const assert = require('node:assert/strict');
const setup = require('./test-fixtures/native-party');
const f = setup();
try {
  const { ready, act, call, create, players, tables } = f;
  ready();
  const host = create(0), guest = create(1);
  assert.equal(host.status, 200);
  assert.equal(guest.status, 200);
  const pick = r => [r.body.multiRoomId, r.body.multiStageId, r.body.timeMissionIds];
  assert.deepEqual(pick(host), [7, 42, [420]]);
  assert.deepEqual(pick(guest), pick(host), 'the guest must adopt the host selection');
  for (const [i, response] of [host, guest].entries()) {
    const { roomId, multiStageId, timeMissionIds } = players[i].multiRoom;
    assert.deepEqual([roomId, multiStageId, timeMissionIds], pick(host));
    for (const list of [response.body.userTreasures, response.body.userEnemyDropItems])
      assert.deepEqual(list, [{ stage: 42, local: i }]);
    assert.equal(call(i, 'start', { multiRoomId: 7, multiStageId: 42 }).status, 409, 'no admission yet');
  }
  assert.ok(players[1].multiRoomSeq > 12);
  assert.equal(create(1).status, 409, 'cannot reuse an admission');
  assert.equal(create(0).status, 409, 'cannot reuse a host attempt');
  act(0, 'ready');
  assert.equal(create(0).status, 409, 'one fresh attempt is insufficient');
  ready();
  assert.equal(create(0).status, 200);
  tables[1].multiTimemission.shift();
  assert.equal(create(1).status, 409, 'unserved mission');
  tables[1].multiStage.shift();
  assert.equal(create(1).status, 409, 'unserved stage');
  act(1, 'cancel');
  assert.equal(create(1).status, 200, 'ordinary solo create still available');
  assert.equal(players[1].multiRoom.multiStageId, 43);
  console.log('PASS ordinary create selection, local state, replay and data skew');
} finally { f.close(); }
