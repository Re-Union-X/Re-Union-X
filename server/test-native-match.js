'use strict';
const assert = require('node:assert/strict');
const setup = require('./test-fixtures/native-party');
const pause = () => new Promise(resolve => setTimeout(resolve, 125));
module.exports = async ({ peerHandler, packet, messages, photon, checkJoinWire }) => {
  const f = setup(), event = '12:4:7', name = 'paired-room';
  const filter = { ubct: false, Kf2K: false, uT8e: event };
  const room = { ...filter, T9fo: 0, YinI: false };
  function connect(i, role = 'game') {
    const p = peerHandler(String(i)), peer = p.handler.peers.values().next().value;
    peer.role = role;
    let sequence = 2, last;
    const send = b => { f.slot(i); p.handler.onMessage(b, p.rinfo); };
    const request = (op, params) => {
      last = packet(6, Buffer.concat([Buffer.from([0xf3, 2, op]), photon.wParams(params)]), sequence++);
      send(last);
    };
    const retry = () => {
      const index = p.sent.length;
      send(last);
      assert.equal(p.sent[index][12], 1);
      assert.equal(p.sent[index].readUInt32BE(24), last.readUInt32BE(20));
    };
    const motion = (number, bytes) => {
      const data = Buffer.alloc(4);
      data.writeUInt32BE(number);
      const b = packet(7, Buffer.concat([data, Buffer.from([0xf3, 2, 253]), photon.wParams({ 244: 3, 245: { bytes } })]), sequence - 1);
      b[14] = 0;
      send(b);
    };
    const take = () => messages(p.sent.splice(0));
    const disconnect = () => send(packet(4, Buffer.alloc(0), sequence++));
    return { peer, request, take, disconnect, logs: p.logs, retry, motion, sent: p.sent };
  }
  const master = (i, expected = filter) => {
    const m = connect(i, 'master');
    m.request(225, { 248: expected });
    const [response] = m.take();
    m.disconnect();
    assert.equal(response.op, 225);
    return response;
  };
  const join = (i, which = name) => {
    const p = connect(i);
    p.request(226, { 255: which, 249: { seat: i }, ...(i ? {} : { 248: room }) });
    return p;
  };
  try {
    f.ready();
    assert.equal(f.create(0).status, 200);
    assert.equal(master(0).rc, 32760);
    const h = join(0);
    assert.equal(h.take().length, 0, 'host holds direct 226 until a guest joins');
    assert.equal(f.create(1).status, 200);
    assert.notEqual(master(1, { ...filter, uT8e: '11:9:7' }).rc, 0);
    assert.notEqual(master(1, { ...filter, ubct: true }).rc, 0);
    const redirect = master(1);
    assert.equal(redirect.rc, 0);
    assert.equal(redirect.params[255], name);
    assert.equal(join(1, 'other').take()[0].rc, 32764);
    const g = join(1);
    await pause();
    checkJoinWire(h, g);
    for (const [i, peer] of [h, g].entries()) {
      const [reply] = peer.take();
      assert.equal(reply.rc, 0);
      assert.equal(reply.params[254], i + 1);
      assert.deepEqual(reply.params[252], [1, 2]);
      assert.equal(reply.params[248].uT8e, event);
      assert.deepEqual(reply.params[249], { 1: { seat: 0 }, 2: { seat: 1 } });
      const start = { multiStageId: 42, multiRoomId: 7, userKeybladeId: 3 + i };
      for (const bad of [{ multiRoomId: 8 }, { multiStageId: 43 }, { multiId: 6 }])
        assert.equal(f.call(i, 'start', { ...start, ...bad }).status, 409);
      const ok = f.call(i, 'start', start);
      assert.equal(ok.status, 200);
      assert.equal(ok.body.userKeybladeId, i + 3);
      assert.equal(ok.body.userData.userPoint.count, i + 10);
    }
    assert.equal(join(1).take()[0].rc, 32764, 'one guest per redirect');
    console.log('PASS native direct 225, 226, reciprocal actor tables and guarded start');
    await require('./test-native-events')({ h, g, pause, f });
    const open = () => {
      f.ready();
      assert.equal(f.create(0).status, 200);
      assert.equal(master(0).rc, 32760);
      return join(0);
    };
    const replaced = open();
    assert.equal(f.create(1).status, 200);
    assert.equal(master(1).rc, 0);
    const next = open();
    assert.equal(join(1).take()[0].rc, 32764, 'old redirect cannot enter a replacement');
    await pause();
    assert.equal(replaced.take()[0].rc, 32764);
    assert.equal(f.create(1).status, 200);
    assert.equal(master(1).rc, 0);
    next.peer.pendingParty.at = Date.now() - 10001;
    await pause();
    assert.equal(next.take()[0].rc, 32764, 'no solo success after timeout');
    assert.equal(join(1).take()[0].rc, 32764);
    console.log('PASS replacement, late guest and timeout');
    f.ready();
    assert.equal(f.create(0).status, 200);
    const file = require('node:path').join(f.directory, 'party-launch-0.json'), fs = require('node:fs');
    const stale = JSON.parse(fs.readFileSync(file));
    stale.choice.multiStageId++;
    fs.writeFileSync(file, JSON.stringify(stale));
    assert.equal(master(0).rc, 32764, 'changed selection must invalidate the pending reservation');
  } finally { f.close(); }
};
