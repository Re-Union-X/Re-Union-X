'use strict';
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const attach = require('./hosted-frames');
const bytes = [], out = [], sink = new PassThrough();
sink.on('data', b => bytes.push(b));
const send = attach(sink, () => {});
send(17, Buffer.from('first'));
send(4, Buffer.from('next'));
const stream = new PassThrough(), wire = Buffer.concat(bytes);
attach(stream, (peer, packet) => out.push([peer, packet.toString()]));
stream.write(wire.subarray(0, 3));
assert.deepEqual(out, [], 'a partial stream read must never become a game datagram');
stream.write(wire.subarray(3, 6));
assert.deepEqual(out, []);
stream.write(wire.subarray(6));
assert.deepEqual(out, [[17, 'first'], [4, 'next']]);
assert.throws(() => send(0, Buffer.from('x')));
assert.throws(() => send(1, Buffer.alloc(65508)));
for (const invalid of [[0, 0, 0, 9], [0, 1, 0, 0], [0, 1, 255, 255]]) {
  const broken = new PassThrough();
  attach(broken, () => assert.fail('invalid game frame'));
  broken.write(Buffer.from(invalid));
  assert.equal(broken.destroyed, true);
}
stream.destroy();
sink.destroy();
console.log('PASS opaque Photon datagram boundaries, split and merged reads, malformed framing');
