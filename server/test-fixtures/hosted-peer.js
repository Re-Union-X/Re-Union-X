'use strict';
const { once } = require('node:events'), assert = require('node:assert/strict');
const photon = require('../photon'), address = '127.0.0.1';
module.exports = async (endpoint, handler, role) => {
  const udp = require('node:dgram').createSocket('udp4'), queue = [];
  await new Promise(resolve => udp.bind(0, address, resolve));
  let sequence = 0;
  const issue = (type, op, params, seq = 0) => {
    const payload = op ? Buffer.concat([Buffer.from([0xf3, 2, op]), photon.wParams(params)]) : Buffer.alloc(2);
    const offset = type === 7 ? 28 : 24, b = Buffer.alloc(offset + payload.length);
    b[3] = 1;
    b[12] = type;
    b[14] = type === 7 ? 0 : 1;
    b.writeUInt32BE(b.length - 12, 16);
    b.writeUInt32BE(type === 7 ? sequence : ++sequence, 20);
    if (type === 7) b.writeUInt32BE(seq, 24);
    payload.copy(b, offset);
    udp.send(b, endpoint.ports.photon, address);
  };
  const known = new Set(handler.peers.keys()), connected = once(udp, 'message');
  issue(2);
  await connected;
  const peers = [...handler.peers].filter(([key]) => !known.has(key));
  assert.equal(peers.length, 1);
  // Same synthetic gameplay boundary as game-worker.js. No title session in this test.
  peers[0][1].role = role;
  udp.on('message', b => {
    for (let p = 12; p < b.length;) {
      const n = b.readUInt32BE(p + 4), t = b[p];
      if (t === 6 || t === 7) queue.push(photon.decodeMessage(b.subarray(p + (t === 7 ? 16 : 12), p + n)));
      p += n;
    }
  });
  const take = async predicate => {
    for (let i = 0; i < 200; i++) {
      const index = queue.findIndex(predicate);
      if (index !== -1) return queue.splice(index, 1)[0];
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.fail('missing synthetic game response');
  };
  return { issue, take, close: () => udp.close() };
};
