'use strict';
const assert = require('node:assert/strict');
const { MessageChannel } = require('node:worker_threads');
const game = require('./hosted-game')('fixture', 5055, () => {});
const fixture = ['0', '1'].map(slot => {
  const { port1, port2 } = new MessageChannel(), sent = [];
  const receive = game.attach(slot, port2, (id, b) => sent.push([id, b.readUInt16BE(0)]));
  return { port1, receive, sent };
});
const connect = Buffer.alloc(26);
connect[3] = 1;
connect[12] = 2;
connect[13] = 255;
connect[14] = 1;
connect.writeUInt32BE(14, 16);
connect.writeUInt32BE(1, 20);
try {
  for (const seat of fixture) seat.receive(9, connect);
  assert.deepEqual(fixture.map(s => s.sent), [[[9, 1]], [[9, 2]]],
    'two seats using the same game association need independent peers in the one handler');
  for (const slot of ['0', '1', '2', null]) assert.throws(() => game.attach(slot));
  game.close();
  fixture[1].receive(2, connect);
  assert.equal(fixture[1].sent.length, 1, 'a retired seat cannot resume');
  console.log('PASS distinct peer numbers on the same association and closed seat rejection');
} finally { game.close(); for (const f of fixture) f.port1.close(); }
