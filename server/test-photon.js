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

// a fragment header announcing a huge message is refused before any allocation; an offset past the total too
const frag = (seq, start, cnt, num, total, off, data) => {
  const h = Buffer.alloc(20); h.writeUInt32BE(start, 0); h.writeUInt32BE(cnt, 4); h.writeUInt32BE(num, 8); h.writeUInt32BE(total, 12); h.writeUInt32BE(off, 16);
  return cmd(8, 0, 1, seq, Buffer.concat([h, data]));
};
run('fragment_limits', () => {
  const r = rig(); r.connect();
  r.send([frag(10, 10, 2, 0, 0x7fffffff, 0, Buffer.alloc(8))]);
  assert.ok(!Object.keys(r.peer().frags || {}).length, 'huge total held');
  r.send([frag(11, 11, 2, 0, 100, 96, Buffer.alloc(8))]);
  assert.ok(!Object.keys(r.peer().frags || {}).length, 'offset past the total held');
  assert.ok(r.logs.some((l) => /rejected/.test(l)), 'not logged');
  // a real two-fragment message still reassembles
  const msg = request(229, { 213: 'x'.repeat(30) });
  const half = Math.ceil(msg.length / 2);
  r.send([frag(12, 12, 2, 0, msg.length, 0, msg.subarray(0, half))]);
  const m = r.msgs(r.send([frag(13, 12, 2, 1, msg.length, half, msg.subarray(half))]));
  assert.ok(m.some((x) => x.kind === 'RESPONSE' && x.op === 229), 'reassembled request not answered');
});

run('fragment_stale_dropped', () => {
  const r = rig(); r.connect();
  const realNow = Date.now; let t = realNow();
  Date.now = () => t;
  try {
    r.send([frag(20, 20, 3, 0, 300, 0, Buffer.alloc(100))]);
    assert.strictEqual(Object.keys(r.peer().frags).length, 1);
    t += 60000;
    r.send([frag(30, 30, 3, 0, 300, 0, Buffer.alloc(100))]);
    assert.deepStrictEqual(Object.keys(r.peer().frags), ['30'], 'stale message kept');
    for (let i = 0; i < 20; i++) r.send([frag(40 + i * 3, 40 + i * 3, 3, 0, 300, 0, Buffer.alloc(100))]);
    assert.ok(Object.keys(r.peer().frags).length <= 8, 'pending messages not capped');
  } finally { Date.now = realNow; }
});

run('peers_capped', () => {
  const r = rig();
  for (let i = 0; i < 200; i++) r.h.onMessage(datagram([cmd(2, 0xff, 1, 1, Buffer.alloc(40))]), { address: '9.9.9.9', port: 1000 + i });
  assert.ok(r.h.peers.size <= P.MAX_PEERS, `peers ${r.h.peers.size}`);
  const realNow = Date.now; const t = realNow();
  Date.now = () => t + 3600000;
  try {
    r.h.onMessage(datagram([cmd(2, 0xff, 1, 1, Buffer.alloc(40))]), { address: '8.8.8.8', port: 1 });
    assert.strictEqual(r.h.peers.size, 1, 'quiet peers kept');
  } finally { Date.now = realNow; }
});

run('send_error_logged', () => {
  const logs = [];
  const sock = { send: (buf, port, addr, cb) => cb(new Error('EHOSTUNREACH')) };
  P.sendLogged(sock, (...a) => logs.push(a.join(' ')))(Buffer.alloc(1), 5, '1.1.1.1');
  assert.ok(logs.length === 1 && /send to 1\.1\.1\.1:5 failed: EHOSTUNREACH/.test(logs[0]) && !/not started/.test(logs[0]), logs[0]);
});

// Photon answers while the server thread is busy (phone 07-12 / companion 08-12: a /multi/clear of several seconds on a phone held
// the event loop; the client's PING went unanswered, it disconnected and reported 1040 connectionErrorReturn). The emulator runs in
// its own thread: a CONNECT sent while the main thread blocks for 1.5 s is answered at once. The client socket lives in a worker too,
// so the reply time is not delayed by the block either.
async function photonThreadTest() {
  const { Worker } = require('worker_threads');
  const port = 40000 + (process.pid % 20000);
  const sock = P.startPhoton(port, () => {}, '127.0.0.1:' + port);
  try {
    await new Promise((r) => setTimeout(r, 400));   // bind
    const pkt = datagram([cmd(2, 0xff, 1, 1, Buffer.alloc(40))]);
    const client = new Worker(`
      const { parentPort, workerData } = require('worker_threads');
      const s = require('dgram').createSocket('udp4');
      s.on('message', () => { parentPort.postMessage(Date.now()); s.close(); });
      s.send(Buffer.from(workerData.pkt), workerData.port, '127.0.0.1');
      parentPort.postMessage('sent:' + Date.now());`, { eval: true, workerData: { pkt: [...pkt], port } });
    const got = new Promise((resolve) => { let sent = 0; client.on('message', (m) => {
      if (typeof m === 'string') { sent = Number(m.slice(5)); const end = Date.now() + 1500; while (Date.now() < end) { /* busy server */ } }
      else resolve(m - sent);
    }); });
    const ms = await Promise.race([got, new Promise((r) => setTimeout(() => r(Infinity), 4000))]);
    client.terminate();
    if (ms > 600) throw new Error(`Photon reply ${ms} ms after the CONNECT while the server thread was busy (expected < 600)`);
    console.log(`ok photon_answers_while_server_busy (${ms} ms)`);
  } catch (e) { failed++; console.log(`FAIL photon_answers_while_server_busy: ${e.message}`); }
  finally { if (sock && sock.terminate) await sock.terminate(); else if (sock && sock.close) sock.close(); }
}

photonThreadTest().then(() => {
  if (failed) { console.log(`test-photon: ${failed} FAILED`); process.exit(1); }
  console.log('test-photon: OK');
});
