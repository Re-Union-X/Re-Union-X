'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), { basename } = require('node:path');
const { mock } = require('node:test'), { performance } = require('node:perf_hooks');
const launch = require('./party-launch'), waiting = require('./party-waiting');
const open = require('./party-stream'), { raise } = require('./party-events');

function trial(initial, later = initial, revoke = false, lead = initial * 6) {
  const f = require('./test-fixtures/native-party')(), polls = [], deliveries = [];
  let time = 0, reads = 0, cost = initial;
  try {
    f.ready();
    const [h, g] = [0, 1].map(i => {
      assert.equal(f.create(i).status, 200);
      return launch.local();
    });
    const props = Buffer.alloc(0), id = h.ticket.id;
    h.session = g.session = waiting.publishHost(h.c, { room: 'window', launch: id, playerProps: props });
    h.guest = g.guest = waiting.publishGuest(g.c, waiting.matchGuest(g.c, undefined, id), props);
    mock.method(performance, 'now', () => time);
    mock.method(Date, 'now', () => time);
    mock.method(global, 'setInterval', fn => { polls.push(fn); return { unref() {} }; });
    for (const a of [h, g]) a.stream = open(a, () => true, () => deliveries.push(time), () => {});
    for (time of [100, 1100]) raise(h, { 244: 3 }, {}, 0, time);
    const read = fs.readFileSync;
    mock.method(fs, 'readFileSync', (file, ...args) => {
      if (basename(file).startsWith('party-')) { reads++; time += cost; }
      return read(file, ...args);
    });
    const poll = at => { time = at; polls[1](); };
    poll(5000);
    const due = deliveries[0] + 1000;
    assert.deepEqual(deliveries, [5000 + initial * 6]);
    cost = later;
    if (initial === later) {
      for (let next = Math.max(5025, time); next < 8200 && deliveries.length < 2; next = Math.max(next + 25, time))
        poll(next);
      assert.equal(reads, 18, 'one check per delivery and the held heartbeat');
    } else {
      poll(due - lead);
      if (later < initial) {
        poll(due - 1);
        assert.equal(deliveries.length, 1, 'an early check cannot authorize early delivery');
        assert.equal(reads, 12, 'no repeated speculative reads');
        if (revoke) f.party('replacement', 6);
        poll(due);
        if (revoke) {
          assert.ok(g.closed && deliveries.length === 1, 'recheck after a completed early check');
          return;
        }
        assert.equal(reads, 18, 'the final dispatch needs fresh validation');
      }
    }
    assert.equal(deliveries.length, 2);
    assert.ok(deliveries[1] >= due);
    return deliveries[1] - due;
  } finally { mock.restoreAll(); f.close(); }
}
const late = [0, 5, 10, 20].map(cost => trial(cost));
console.log('Delivery lateness in ms at 0, 5, 10, 20 ms per read', late);
assert.ok(late.every(ms => ms < 25), 'a stable check cost should fit within one poll of the deadline');
assert.equal(trial(20, 5), 30);
assert.equal(trial(5, 20), 90);
assert.equal(trial(5, 20, false, 50), 70, 'a heartbeat that crosses the deadline can dispatch in the same turn');
trial(20, 5, true);
console.log('PASS guarded movement deadlines, changing costs, no early dispatch and revocation');
