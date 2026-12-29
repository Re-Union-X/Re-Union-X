'use strict';
const assert = require('node:assert/strict'), { mock } = require('node:test');
const { createHandler } = require('./photon');
const f = require('./test-fixtures/native-party')();
let time = 1700000000000;
let skew = 0;
const clock = mock.method(Date, 'now', () => time - (process.env.KHUX_PARTY_SLOT === '1' ? skew : 0));
function server(slot) {
  f.slot(slot);
  const sent = [];
  const h = createHandler(() => {}, data => sent.push(data));
  return (port, type, seq) => {
    f.slot(slot);
    const packet = Buffer.alloc(type === 2 ? 26 : 24);
    const clientTime = 700 + slot + seq;
    packet[3] = 1;
    packet.writeUInt32BE(clientTime, 4);
    packet[12] = type;
    packet[13] = type === 12 ? 20 : 255;
    packet[14] = 1;
    packet.writeUInt32BE(packet.length - 12, 16);
    packet.writeUInt32BE(seq, 20);
    h.onMessage(packet, { address: '127.0.0.1', port });
    assert.equal(sent.length, 1);
    const ack = sent.shift();
    assert.equal(ack[12], 1);
    assert.equal(ack[13], packet[13]);
    assert.equal(ack.readUInt32BE(24), seq);
    assert.equal(ack.readUInt32BE(28), clientTime);
    return ack.readUInt32BE(4);
  };
}
try {
  const h = server(0);
  time += 180000;
  const g = server(1);
  assert.equal(h(1, 2, 1), 180000);
  f.ready();
  time += 1000;
  assert.equal(f.create(0).status, 200);
  assert.equal(f.create(1).status, 200);
  const pair = (type, seq) => [h(2, type, seq), g(3, type, seq)];
  time += 19;
  const connect = pair(2, 1);
  time += 671;
  const times = pair(12, 2);
  assert.equal(times[0], times[1], 'EG_SERVERTIME should share the party clock');
  assert.deepEqual(connect, [19, 19]);
  assert.deepEqual(times, [690, 690]);
  assert.equal(h(1, 12, 2), 181690, 'the solo peer keeps its original clock');
  f.slot(1);
  const a = require('./party-launch').local();
  const key = JSON.stringify([a.ticket.scope.generation, ...a.ticket.attempts]);
  // The guest clock trails by 158 ms. Outbound I/O takes 50 ms and inbound I/O 40 ms.
  skew = 158;
  const sent = time - 800;
  const sample = { key, sent, read: sent + 208, reply: sent + 218, received: sent + 100 };
  a.sample = sample;
  assert.equal(g(5, 2, 1), 695, 'a bounded asymmetric sample corrects the guest header at CONNECT');
  let port = 6;
  for (const bad of [{ key: 'prior' }, { read: 'invalid' }, { read: sent + 219 },
    { sent: sent + 101 }, { received: sent + 7 }, { received: sent + 300 },
    { received: sent + 500 }, { read: sent + 2000, reply: sent + 2001 }]) {
    a.sample = { ...sample, ...bad };
    assert.equal(g(port++, 2, 1), 532, 'unusable time evidence leaves the ticket clock alone');
  }
  a.sample = Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, k === 'key' ? v : v - 60000]));
  assert.equal(g(port++, 2, 1), 532, 'stale sample');
  assert.equal(g(5, 12, 2), 695, 'never rebase a connected peer');
  // Opposite asymmetric delays of 200 ms and 30 ms give wide individual estimates.
  const slow = [
    { key, sent, read: sent + 358, reply: sent + 368, received: sent + 240 },
    { key, sent: sent + 300, read: sent + 488, reply: sent + 498, received: sent + 540 },
  ];
  for (a.sample of slow) assert.equal(g(port++, 2, 1), 532, 'a wide sample stays uncorrected');
  a.sample = slow;
  assert.equal(g(port++, 2, 1), 690, 'intersect consistent bounds from the same reservation');
  a.sample = [sample, { ...sample, read: sent + 410, reply: sent + 420 }];
  assert.equal(g(port++, 2, 1), 532, 'contradictory bounds stay uncorrected');
  a.sample = [slow[0], { ...slow[1], key: 'prior' }];
  assert.equal(g(port++, 2, 1), 532, 'cannot narrow an estimate across reservations');
  skew = -180;
  a.sample = { key, sent, read: sent - 150, reply: sent - 140, received: sent + 70 };
  assert.equal(g(port, 2, 1), 690, 'the guest can run ahead of the host');
  skew = 0;
  console.log('PASS asymmetric party timing, clock direction, freshness, ordering and fixed peer epoch');
  f.act(0, 'cancel');
  assert.equal(h(4, 2, 1), 181690, 'a cancelled reservation cannot select a clock');
  time += 2 ** 32 - 695;
  assert.deepEqual(pair(5, 3), [0xfffffffb, 0xfffffffb]);
  time += 23;
  assert.deepEqual(pair(12, 4), [18, 18], 'the party clock wraps without switching epochs');
  skew = 158;
  assert.equal(g(5, 12, 3), 23, 'the adjusted peer wraps at 32 bits');
  console.log('PASS party CONNECT, server time, ACK echoes, rollover and solo fallback');
} finally { clock.mock.restore(); f.close(); }
