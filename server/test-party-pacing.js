'use strict';
const assert = require('node:assert/strict'), { mock } = require('node:test');
const { performance } = require('node:perf_hooks');
const launch = require('./party-launch'), waiting = require('./party-waiting');
const open = require('./party-stream'), { raise } = require('./party-events');
const f = require('./test-fixtures/native-party')(), ticks = [], out = [];
let time = 0, checks = 0;
try {
  f.ready();
  const [h, g] = [0, 1].map(i => {
    assert.equal(f.create(i).status, 200);
    return launch.local();
  });
  const props = Buffer.alloc(0), launchId = h.ticket.id;
  h.session = g.session = waiting.publishHost(h.c, { room: 'lane', launch: launchId, playerProps: props });
  h.guest = g.guest = waiting.publishGuest(g.c, waiting.matchGuest(g.c, undefined, launchId), props);
  mock.method(performance, 'now', () => time);
  mock.method(Date, 'now', () => time);
  mock.method(global, 'setInterval', poll => { ticks.push(poll); return { unref() {} }; });
  for (const a of [h, g]) {
    a.stream = open(a, () => { checks++; return true; },
      (from, code, data) => out.push([from, code, data]), () => {});
  }
  const move = (a, at, n) => {
    time = at;
    raise(a, { 244: 3 }, { 245: Buffer.from([n]) });
  };
  const poll = (a, at, expected, reason) => {
    time = at;
    const before = checks;
    ticks[a.actor - 1]();
    if (reason) assert.equal(checks - before, expected, reason);
  };
  const event = (from, n, code = 3) => [from, code, Buffer.from([n])];

  // Different monotonic clock origins. Two reports are waiting on the first read.
  move(h, 100, 1);
  move(h, 868, 2);
  const sendChecks = checks;
  h.stream.send(253, Buffer.from([3]), 0, 1);
  const fs = require('node:fs'), { basename } = require('node:path');
  const reads = mock.method(fs, 'readFileSync');
  poll(g, 5000);
  const guards = reads.mock.calls.map(c => basename(c.arguments[0])).filter(n => n.startsWith('party-'));
  reads.mock.restore();
  assert.equal(guards.length, 6, 'a queued movement should read one set of session records on a heartbeat');
  assert.equal(new Set(guards).size, 6);
  assert.equal(checks - sendChecks, 2, 'one property send and one movement delivery');
  poll(g, 5126);
  assert.deepEqual(out, [event(1, 1)], 'a delayed poll must not collapse the movement interval');
  assert.equal(sendChecks, 2, 'one active session check per peer-only move');
  poll(g, 5767, 1, 'held rows keep the periodic session check');
  assert.equal(out.length, 1, 'preserve the original input interval');
  poll(g, 5768, 2, 'each released row still needs its own check');
  assert.deepEqual(out.splice(0), [event(1, 1), event(1, 2), event(1, 3, 253)]);

  move(g, 6000, 4);
  poll(h, 1200, 1, 'check the first move once');
  poll(h, 1701, 1, 'check the idle session');
  poll(h, 1726, 0, 'do not repeat the idle check on every poll');
  move(g, 7420, 5);
  poll(h, 4398, 1, 'one check on an overdue heartbeat');
  assert.deepEqual(out.splice(0), [event(2, 4), event(2, 5)], 'overdue reports go straight through');
  move(g, 18000, 6);
  move(g, 18768, 7);
  poll(h, 4500);
  assert.deepEqual(out.splice(0), [event(2, 6)], 'do not replay idle time');
  // Change membership during the read. A pre-read check alone would admit this row.
  move(h, 4600, 8);
  const read = waiting.files.read;
  let changed = false;
  mock.method(waiting.files, 'read', file => {
    const row = read(file);
    if (row?.code === 3) { f.party('replacement', 6); changed = true; }
    return row;
  });
  poll(g, 19000, 1, 'recheck membership after reading a queued move');
  assert.ok(changed && g.closed);
  assert.deepEqual(out, [], 'a replaced session must not receive the row just read');
  poll(h, 5101, 1, 'revoke a held report before its delivery deadline');
  assert.ok(h.closed);
  poll(h, 5600);
  assert.deepEqual(out, [], 'held motion cannot enter a replacement session');
  console.log('PASS one session read set per dispatch, idle and held checks, post-read invalidation');
  console.log('PASS motion spacing, ordering, stalls, idle gaps and cancellation');
} finally { mock.restoreAll(); f.close(); }
