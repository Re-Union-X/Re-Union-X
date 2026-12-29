'use strict';
const assert = require('node:assert/strict'), { mock } = require('node:test');
const { performance } = require('node:perf_hooks');

module.exports = ({ peerHandler, packet, photon }) => {
  const f = require('./test-fixtures/native-party')(), polls = [], base = Date.now();
  const expected = { ubct: false, Kf2K: false, uT8e: '12:4:7' };
  let time = 0, serial = 0;
  function join(i) {
    assert.equal(f.create(i).status, 200);
    assert.equal(photon.RESPONDERS[225]({}, { 248: expected }).rc, i ? 0 : 32760);
    const p = peerHandler(String(i)), params = { 255: 'timing', 249: { seat: i } };
    if (!i) params[248] = { ...expected, T9fo: 0 };
    p.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]), photon.wParams(params)]), 2), p.rinfo);
    return p;
  }
  try {
    mock.method(Date, 'now', () => base + time);
    mock.method(performance, 'now', () => time);
    mock.method(global, 'setInterval', (fn, ms) => {
      if (ms === 25) polls[process.env.KHUX_PARTY_SLOT] = fn;
      return { unref() {} };
    });
    f.ready();
    const h = join(0), g = join(1);
    f.slot(0);
    h.handler.onMessage(packet(5), h.rinfo);
    for (const i of [0, 1]) assert.equal(f.call(i, 'start', { multiStageId: 42, multiRoomId: 7 }).status, 200);
    g.sent.length = 0;
    function move(tick, channel) {
      f.slot(0);
      const prefix = Buffer.alloc(4);
      prefix.writeUInt32BE(++serial);
      const data = photon.wParams({ 244: 3, 245: 'test' });
      const b = packet(7, Buffer.concat([prefix, Buffer.from([0xf3, 2, 253]), data]), 2);
      b.writeUInt32BE(tick >>> 0, 4);
      b[13] = channel; b[14] = 0;
      h.handler.onMessage(b, h.rinfo);
    }
    function check(handlerGap, tick, delta, gap, channel = 0) {
      time += 5000;
      move(tick, 0);
      time += handlerGap;
      move(tick + delta, channel);
      f.slot(1);
      polls[1]();
      if (gap) {
        time += gap - 1;
        polls[1]();
        assert.equal(g.sent.length, 1, 'do not compress a burst when the handler was late');
        time++;
        polls[1]();
      }
      assert.deepEqual(g.sent.splice(0).map(b => b[12]), [7, 7], 'release both movements by the deadline');
    }
    check(600, 0xfffffe00, 1000, 1000);
    const timings = p => p.logs.map(line => line.split('[party-timing] ')[1]).filter(Boolean);
    assert.deepEqual(timings(h), [
      'tx room=7 from=1 seq=1 channel=0 packetMs=none handlerMs=none gapMs=none checkMs=0',
      'tx room=7 from=1 seq=2 channel=0 packetMs=1000 handlerMs=600 gapMs=1000 checkMs=0',
    ], 'record only relative packet and handler timing');
    assert.deepEqual(timings(g), [
      'rx room=7 from=1 seq=1 channel=0 holdMs=0 lateMs=none checkMs=0',
      'rx room=7 from=1 seq=2 channel=0 holdMs=1000 lateMs=0 checkMs=0',
    ]);
    check(1413, 3000, 1000, 1000);
    check(120, 6000, 0, 120);
    check(140, 9000, -1, 140);
    check(100, 12000, 70000, 0);
    assert.match(timings(h).at(-1), /packetMs=over handlerMs=100 gapMs=none checkMs=0$/);
    check(300, 30000, 1000, 0, 2);
    const { files } = require('./party-waiting'), read = files.read;
    mock.method(files, 'read', name => {
      if (name.endsWith('party-room-guest-1.json')) time += 11;
      return read(name);
    });
    time += 5000;
    move(200000, 0);
    time += 589;
    move(201000, 0);
    f.slot(1);
    polls[1]();
    time += 1050;
    polls[1]();
    assert.match(timings(h).at(-1), /packetMs=1000 handlerMs=600 gapMs=1000 checkMs=11$/);
    assert.match(timings(g).at(-1), /holdMs=1050 lateMs=61 checkMs=11$/);
    console.log('PASS relative movement timing, bounded logs and existing session check cost');
    console.log('PASS movement header intervals, wrap, stalled handlers, fallback, idle and channel changes');
  } finally { mock.restoreAll(); f.close(); }
};
