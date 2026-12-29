'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const directory = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uc-lobby-'));
const save = (file, data) => fs.writeFileSync(path.join(directory, file + '.json'), JSON.stringify(data));
const h = { directory, slot: '0' }, g = { directory, slot: '1' };
const current = { event: { eventKey: 'spring' }, row: { multiId: 7 } };
const party = require('./test-fixtures/lobby-party')(directory);
try {
  party('first', 12);
  const pair = require('./party-pair-view').view(h);
  assert.equal(pair.generation, 'first', 'lobby must distinguish repeated party names');
  const { state, change } = require('./party-lobby');
  const scope = state(current, h).scope;
  const act = (env, action) => change(current, scope, action, env, 1000);
  assert.equal(act(h, 'start'), null);
  assert.equal(state(null, h), null);
  assert.equal(state({ ...current, row: { multiId: -1 } }, h), null);
  const first = act(h, 'ready');
  assert.ok(first.attempts[0] && !first.attempts[1] && !first.both);
  assert.deepEqual(state(current, g, 1001).attempts, first.attempts);
  assert.equal(act(g, 'ready').both, true);
  assert.equal(state({ ...current, event: { eventKey: 'fall' } }, g, 1001).both, false);
  assert.equal(state({ ...current, row: { multiId: 8 } }, h, 1001).both, false);
  assert.equal(state(current, h, 181000).both, false);
  assert.equal(state(current, g, 999).both, false);
  assert.equal(act(h, 'cancel').both, false);
  const again = act(h, 'ready');
  assert.ok(again.both && again.attempts[0] !== first.attempts[0]);
  const fall = { ...current, event: { eventKey: 'fall' } };
  change(fall, state(fall, h).scope, 'cancel', h, 1001);
  assert.equal(state(current, g, 1001).both, true, 'an unrelated cancel cannot revoke Spring');
  for (const attempt of ['invalid', again.attempts[0]]) {
    save('party-ready-1', { ...scope, at: 1000, slot: '1', attempt });
    assert.equal(state(current, g, 1001).both, false);
  }
  assert.ok(act(g, 'ready').both);
  fs.unlinkSync(path.join(directory, 'party-approval-1.json'));
  assert.equal(act(g, 'ready'), null);
  for (const args of [['first', 13], ['second', 12], ['first', 0]]) {
    party(...args);
    assert.ok(!state(current, h, 1001)?.both);
    assert.equal(act(g, 'cancel'), null);
  }
  console.log('PASS Party lobby readiness and expiry');
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
