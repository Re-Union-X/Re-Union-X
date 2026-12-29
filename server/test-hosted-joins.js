'use strict';
const assert = require('node:assert/strict'), pair = require('./test-fixtures/hosted-pair');
const web = require('./test-fixtures/hosted-web'), peer = require('./test-fixtures/hosted-peer');
const game = { ubct: false, Kf2K: false, uT8e: '12:4:7' };
const timer = setTimeout(() => { throw Error('paired join timed out'); }, 9000);
pair(async ({ h, g, handlers, log }) => {
  assert.equal(handlers.length, 1);
  const api = [h, g].map(web), seen = new Set();
  for (const first of [1, 0]) await round(first, api, [h, g], handlers[0], log, seen);
}).finally(() => clearTimeout(timer)).catch(e => {
  console.error(e.name, e.message, 'expected', e.expected, 'actual', e.actual);
  process.exitCode = 1;
});
async function round(first, api, endpoints, handler, log, seen) {
  const peers = [], offset = log.length;
  let selected;
  try {
    for (const a of api) await a.ready();
    for (const i of [0, 1]) {
      const advertised = (await api[i].call('/multi/status')).serverAddress;
      assert.equal(advertised, '127.0.0.1:' + endpoints[0].ports.photon);
      selected = await api[i].create();
      const master = await peer(endpoints[i], handler, 'master');
      master.issue(6, 225, { 248: game });
      const redirect = await master.take(m => m.op === 225);
      assert.equal(redirect.rc, i ? 0 : 32760);
      if (i) assert.equal(redirect.params[230], advertised);
      master.close();
      const p = await peer(endpoints[i], handler, 'game');
      peers.push(p);
      p.issue(6, 226, { 255: 'spring', 249: { actor: i + 1 }, ...(i ? {} : { 248: { ...game, T9fo: 0 } }) });
    }
    for (const [i, p] of peers.entries()) {
      const join = await p.take(m => m.op === 226);
      assert.equal(join.params[254], i + 1);
      assert.deepEqual(join.params[252], [1, 2]);
    }
    const keys = log.slice(offset).filter(t => t.startsWith('[party-pair]')).map(t => t.split(' launch=')[1]);
    assert.equal(keys.length, 2, 'both seats must report the same private round digests');
    assert.equal(keys[0], keys[1]);
    assert.ok(!seen.has(keys[0]), 'the new game cannot inherit a retired pair');
    seen.add(keys[0]);
    const room = { multiId: 7, multiRoomId: selected.multiRoomId, multiStageId: selected.multiStageId };
    for (const i of [first, 1 - first]) {
      const a = await api[i].call('/multi/start', { ...room, userKeybladeId: 10 + i });
      assert.equal(a.userKeybladeId, 10 + i);
      assert.equal(a.userData.userPoint.count, 90 + i);
    }
    await api[first].call('/multi/retire', { ...room, multiRoomId: room.multiRoomId - 1 });
    for (const i of [first, 1 - first]) {
      for (const seq of [1, 2]) peers[i].issue(7, 253, { 244: 3, 245: 'synthetic-' + seq }, seq);
      for (const seq of [1, 2]) {
        const e = await peers[1 - i].take(m => m.code === 3);
        assert.equal(e.params[254], i + 1);
        assert.equal(e.params[245], 'synthetic-' + seq);
      }
    }
    const events = log.slice(offset).filter(t => t.startsWith('[party-event]'));
    assert.equal(events.length, 8);
    const receipts = dir => events.filter(t => t.startsWith('[party-event] ' + dir)).map(t => t.slice(16)).sort();
    assert.deepEqual(receipts('tx'), receipts('rx'));
    await api[first].call('/multi/retire', room);
    await api[1 - first].call('/multi/start', room, 409);
    await api[1 - first].call('/multi/retire', room);
    console.log('PASS private paired join, start, ordered reciprocal motion and release, first actor', first + 1);
  } finally { for (const p of peers) p.close(); }
}
