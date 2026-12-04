// Photon emulator tests (Union Cross, I-056): protocol round trip, handshake, lobby/game responders, encryption, bad input.
//   node server/test-photon.js
'use strict';
const assert = require('assert');
const P = require('./photon');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

// ---- helpers: build client datagrams, parse server datagrams ----
const cmd = (type, channel, flags, seq, payload) => {
  const h = Buffer.alloc(12);
  h[0] = type; h[1] = channel; h[2] = flags; h.writeUInt32BE(12 + payload.length, 4); h.writeUInt32BE(seq, 8);
  return Buffer.concat([h, payload]);
};
const datagram = (cmds, peerId = 0xffff) => {
  const h = Buffer.alloc(12); h.writeUInt16BE(peerId, 0); h[3] = cmds.length; h.writeUInt32BE(1000, 4); h.writeUInt32BE(7, 8);
  return Buffer.concat([h, ...cmds]);
};
const request = (op, params) => Buffer.concat([Buffer.from([0xf3, 2, op]), P.wParams(params)]);
const parse = (buf) => {
  const out = []; let o = 12;
  const n = buf[3];
  for (let i = 0; i < n; i++) { const len = buf.readUInt32BE(o + 4); out.push({ type: buf[o], channel: buf[o + 1], payload: buf.subarray(o + 12, o + len) }); o += len; }
  return out;
};
function rig() {
  const sent = []; const logs = [];
  const h = P.createHandler((...a) => logs.push(a.join(' ')), (buf, port, addr) => sent.push({ buf, port, addr }), '10.0.0.5:5055');
  const rinfo = { address: '1.2.3.4', port: 4000 };
  const send = (cmds) => { sent.length = 0; h.onMessage(datagram(cmds), rinfo); return sent.flatMap((s) => parse(s.buf)); };
  const msgs = (cmds) => cmds.filter((c) => c.type === 6 || c.type === 8).map((c) => P.decodeMessage(c.payload));
  const connect = () => send([cmd(2, 0xff, 1, 1, Buffer.alloc(40))]);
  const ask = (op, params) => msgs(send([cmd(6, 0, 1, ++rig.seq, request(op, params))]));
  rig.seq = 1;
  return { h, logs, send, msgs, connect, ask, peer: () => h.peers.get('1.2.3.4:4000') };
}

run('protocol16_round_trip', () => {
  const params = { 255: 'room', 254: 1, 249: { a: 1 } };
  const d = P.decodeMessage(P.opResponse(230, 0, null, params));
  assert.strictEqual(d.kind, 'RESPONSE'); assert.strictEqual(d.op, 230); assert.strictEqual(d.rc, 0);
  assert.deepStrictEqual(d.params, { 255: 'room', 254: 1, 249: { a: 1 } });
  const e = P.decodeMessage(P.eventMsg(255, params));
  assert.strictEqual(e.kind, 'EVENT'); assert.strictEqual(e.code, 255); assert.deepStrictEqual(e.params, d.params);
  // the 3-argument form (op, rc, params) of the plan works too
  assert.deepStrictEqual(P.decodeMessage(P.opResponse(230, 0, params)).params, params);
});

run('connect_handshake', () => {
  const r = rig();
  const cmds = r.connect();
  assert(cmds.some((c) => c.type === 3), 'no VERIFY_CONNECT');
  assert(cmds.some((c) => c.type === 1), 'no ACK');
  const p = r.peer();
  assert(p && p.verified);
  const v = cmds.find((c) => c.type === 3);
  assert.strictEqual(v.payload.readUInt16BE(0), p.id, 'peer id in VERIFY_CONNECT');
});

run('join_lobby', () => {
  const r = rig(); r.connect();
  const m = r.ask(229, { 213: 'lobby' });
  const resp = m.find((x) => x.kind === 'RESPONSE');
  assert(resp && resp.op === 229 && resp.rc === 0);
  const codes = m.filter((x) => x.kind === 'EVENT').map((x) => x.code);
  assert(codes.includes(226) && codes.includes(230), `events ${codes}`);
});

run('join_random_none', () => {
  const r = rig(); r.connect();
  const resp = r.ask(225, {}).find((x) => x.kind === 'RESPONSE');
  assert(resp && resp.rc === 32760, JSON.stringify(resp));
});

run('master_redirect_then_join', () => {
  const r = rig(); r.connect();
  const red = r.ask(226, { 255: 'room1' }).find((x) => x.kind === 'RESPONSE');
  assert(red && red.params[230] === '10.0.0.5:5055' && red.params[255] === 'room1', JSON.stringify(red));
  r.ask(230, { 221: 'tok' });
  assert.strictEqual(r.peer().role, 'game');
  const m = r.ask(226, { 255: 'room1', 249: { hash: { 1: 'x' } } });
  const resp = m.find((x) => x.kind === 'RESPONSE');
  assert(resp && resp.rc === 0 && resp.params[254] === 1, JSON.stringify(resp));
  assert(m.some((x) => x.kind === 'EVENT' && x.code === 255), 'no Join event');
});

run('encryption_round_trip', () => {
  const a = P.newDh(), b = P.newDh();
  const sa = P.modPow(BigInt('0x' + b.pub.toString('hex')), a.secret, P.PRIME);
  const sb = P.modPow(BigInt('0x' + a.pub.toString('hex')), b.secret, P.PRIME);
  assert.strictEqual(sa, sb);
  const plain = Buffer.from('hello union cross, this is a payload');
  const vs = P.cipherVariants(sa);
  const v = vs[0];
  const back = P.tryDecrypt(v, P.encryptWith(v, plain));
  assert(back && back.pt.equals(plain));
  const other = P.cipherVariants(sb)[0];
  const back2 = P.tryDecrypt(other, P.encryptWith(v, plain));
  assert(back2 && back2.pt.equals(plain), 'other side decrypts');
});

run('bad_datagram', () => {
  const r = rig();
  r.h.onMessage(Buffer.from([1, 2, 3]), { address: '1.2.3.4', port: 4000 });
  assert(r.logs.length >= 1, 'no log line');
  // a truncated command and garbage payload never throw either
  r.connect();
  r.h.onMessage(datagram([cmd(6, 0, 1, 9, Buffer.from([0xf3, 2, 226, 0xff, 0xff, 1]))]), { address: '1.2.3.4', port: 4000 });
  r.h.onMessage(Buffer.alloc(30, 0xff), { address: '1.2.3.4', port: 4000 });
});

if (failed) { console.log(`test-photon: ${failed} FAILED`); process.exit(1); }
console.log('test-photon: OK');
