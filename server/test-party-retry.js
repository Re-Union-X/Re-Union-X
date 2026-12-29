'use strict';
const assert = require('node:assert/strict');
module.exports = ({ peerHandler, packet, messages, photon }) => {
  const f = require('./test-fixtures/native-party')();
  const find = { 248: { uT8e: '12:4:7', ubct: false, Kf2K: false } };
  const request = (op, data) => Buffer.concat([Buffer.from([0xf3, 2, op]), photon.wParams(data)]);
  const body = request(225, find);
  function run(p, packets) {
    for (const b of packets) p.handler.onMessage(b, p.rinfo);
    const sent = p.sent.splice(0), acks = [];
    for (const b of sent) {
      for (let n = 12; n < b.length; n += b.readUInt32BE(n + 4))
        if (b[n] === 1) acks.push([b[n + 1], b.readUInt32BE(n + 12)]);
    }
    assert.deepEqual(acks, packets.map(b => [b[13], b.readUInt32BE(20)]), 'each delivery needs an ACK');
    return messages(sent).map(m => m.rc);
  }
  function transmit(p, seq = 5, channel = 0, payload = body) {
    const b = packet(6, payload, seq);
    b[13] = channel;
    return run(p, [b]);
  }
  try {
    const p = peerHandler('0');
    assert.deepEqual(transmit(p), [32760]);
    assert.deepEqual(transmit(p), [32760], 'solo is unaffected');
    f.ready(); f.create(0);
    assert.deepEqual(transmit(p), [32760]);
    assert.deepEqual(transmit(p), [], 'an identical master retry is ACK only');
    assert.deepEqual(transmit(p, 6), [32760]);
    assert.deepEqual(transmit(p, 5, 1), [32760]);
    const changed = request(225, { 248: { ...find[248], ubct: true } });
    assert.deepEqual(transmit(p, 5, 0, changed), [32764]);
    assert.deepEqual(transmit(peerHandler('0')), [32760]);
    f.ready(); f.create(0);
    assert.deepEqual(transmit(p), [32760], 'a new reservation owns its own history');
    const join = request(226, { 255: 'spring', 248: { ...find[248], T9fo: 0 }, 249: { seat: 1 } });
    const fragments = [0, 1].map(i => {
      const header = Buffer.alloc(20), offset = i * 12;
      [7, 2, i, join.length, offset].forEach((v, k) => header.writeUInt32BE(v, 4 * k));
      return packet(8, Buffer.concat([header, join.subarray(offset, i ? undefined : 12)]), 7 + i);
    });
    assert.deepEqual(run(p, fragments), []);
    assert.deepEqual(run(p, fragments.reverse()), [], 'reassembled retry uses the first sequence');
    assert.deepEqual(transmit(p, 9, 0, join), [32764], 'a distinct join is still checked');
    p.handler.onMessage(packet(4, Buffer.alloc(0), 10), p.rinfo);
    console.log('PASS reliable retry, ACKs, fragment order, channel, sequence, content, peer and room scope');
  } finally { f.close(); }
};
