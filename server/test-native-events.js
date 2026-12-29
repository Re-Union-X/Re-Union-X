'use strict';
const assert = require('node:assert/strict');

module.exports = async ({ h, g, pause, f }) => {
  const start = { 231: { YinI: false }, 250: true, 251: { YinI: true, start: 41 } };
  h.request(252, start);
  h.retry();
  await pause();
  const room = { kind: 'EVENT', code: 253, params: { 253: 0, 254: 1, 251: { YinI: true, start: 41 } } };
  assert.deepEqual(g.take(), [room], 'property update reaches the other actor');
  const accepted = h.take();
  assert.deepEqual(accepted.filter(m => m.kind === 'RESPONSE').map(m => m.rc), [0], 'a CAS retry is ACK only');
  assert.deepEqual(accepted.filter(m => m.kind === 'EVENT'), [room]);
  h.request(252, start);
  assert.equal(h.take()[0].rc, -2, 'a new sequence must still check the expected value');
  g.request(252, { 231: { YinI: false }, 250: true, 251: { start: 42 } });
  await pause();
  assert.notEqual(g.take()[0].rc, 0, 'stale expected value must not win');
  assert.deepEqual(h.take(), []);
  g.request(252, { 253: 2, 250: true, 251: { health: 300 } });
  g.retry();
  await pause();
  const actor = { kind: 'EVENT', code: 253, params: { 253: 2, 254: 2, 251: { health: 300 } } };
  assert.deepEqual(h.take(), [actor]);
  assert.deepEqual(g.take().filter(m => m.kind === 'EVENT'), [actor]);
  // Both writes finish in the same turn before either actor's polling interval can run.
  const change = value => ({ 250: true, 251: { cursor: { bytes: value } } });
  for (const [first, second, ids] of [[h, g, [1, 2]], [g, h, [2, 1]]]) {
    first.request(252, change('01'));
    second.request(252, change('02'));
    await pause();
    for (const peer of [h, g]) {
      const results = peer.take();
      assert.deepEqual(results.filter(m => m.kind === 'RESPONSE').map(m => m.rc), [0]);
      assert.deepEqual(results.filter(m => m.kind === 'EVENT').map(m => [m.params[254], m.params[251].cursor.bytes]),
        [[ids[0], '01'], [ids[1], '02']], 'both actors must see the same commit order');
    }
  }
  const move = (source, bytes, other = {}) => source.request(253, { 244: 3, 245: { bytes }, ...other });
  const motion = (from, bytes) => ({ kind: 'EVENT', code: 3, params: { 254: from, 245: { bytes } } });
  h.motion(1, '010203'); h.motion(2, '1001'); move(g, '0506');
  await pause();
  assert.deepEqual(g.take(), [motion(1, '010203'), motion(1, '1001')]);
  assert.deepEqual(h.take(), [motion(2, '0506')]);
  for (const [sender, recipient] of [[h, g], [g, h]]) {
    const entry = sender.logs.find(line => line.includes('[party-event] tx') && line.includes(' code=3 '));
    const details = entry.split(' tx ')[1];
    assert.match(details, /^room=7 from=[12] to=[12] code=3 seq=\d+ digest=[a-f0-9]{16}$/);
    assert.ok(recipient.logs.some(line => line.endsWith(' rx ' + details)));
  }
  move(h, '0102', { 246: 1 });
  move(g, '0304', { 246: 2 });
  move(h, '0506', { 252: [2] });
  await pause();
  assert.deepEqual(h.take(), [motion(1, '0102'), motion(2, '0304')]);
  assert.deepEqual(g.take(), [motion(1, '0102'), motion(1, '0506')]);
  move(h, 'abab', { 252: [1] });
  assert.deepEqual(h.take(), [motion(1, 'abab')]);
  f.party('spring-party', 6);
  move(h, 'aaaa'); move(g, 'bbbb');
  await pause();
  assert.deepEqual(g.take(), []);
  assert.deepEqual(h.take(), []);
  h.disconnect(); g.disconnect();
  assert.deepEqual(require('node:fs').readdirSync(f.directory).filter(n => /^party-(live|room)-/.test(n)), []);
  console.log('PASS shared property updates, stale write, ordered movement, recipients and leave');
};
