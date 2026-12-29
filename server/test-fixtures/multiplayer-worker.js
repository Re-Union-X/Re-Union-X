// Run the game worker with a socket double. All traffic stays in this process.
const wt = require('node:worker_threads');
require('node:dgram').createSocket = () => Object.assign(new (require('node:events').EventEmitter)(), { bind() { }, send() { throw Error('dry socket only'); } });
const photon = require('../photon'), slot = process.env.KHUX_PARTY_SLOT;
function packet(type, payload = Buffer.alloc(0), seq = 1) {
  const datagram = Buffer.alloc(24 + payload.length);
  datagram[3] = 1;
  datagram[12] = type;
  datagram[13] = 0;
  datagram[14] = 1;
  datagram.writeUInt32BE(12 + payload.length, 16);
  datagram.writeUInt32BE(seq, 20);
  payload.copy(datagram, 24);
  return datagram;
}
function messages(sent) {
  const out = [], fragments = new Map();
  for (const datagram of sent) {
    let offset = 12;
    for (let n = 0; n < datagram[3]; n++) {
      const size = datagram.readUInt32BE(offset + 4);
      const body = datagram.subarray(offset + 12, offset + size);
      if (datagram[offset] === 6)
        out.push(photon.decodeMessage(body));
      if (datagram[offset] === 8) {
        const start = body.readUInt32BE(0), count = body.readUInt32BE(4);
        const number = body.readUInt32BE(8), total = body.readUInt32BE(12);
        const at = body.readUInt32BE(16);
        let fragment = fragments.get(start);
        if (!fragment) {
          fragment = { data: Buffer.alloc(total), seen: new Set() };
          fragments.set(start, fragment);
        }
        body.subarray(20).copy(fragment.data, at);
        fragment.seen.add(number);
        if (fragment.seen.size === count) {
          out.push(photon.decodeMessage(fragment.data));
          fragments.delete(start);
        }
      }
      offset += size;
    }
  }
  return out;
}
function peerHandler(slot) {
  process.env.KHUX_PARTY_SLOT = slot;
  const sent = [], logs = [];
  const handler = photon.createHandler((...parts) => logs.push(parts.join(' ')), (data) => sent.push(data));
  const rinfo = { address: '127.0.0.1', port: slot === '0' ? 5100 : 5101 };
  handler.onMessage(packet(2, Buffer.alloc(2)), rinfo);
  handler.peers.values().next().value.role = 'game';
  sent.length = 0;
  return { handler, sent, logs, rinfo };
}
const game = peerHandler(slot);
let seq = 3;
function request(op, body) { game.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, op]), photon.wParams(body)]), seq++), game.rinfo); }
function summary() { return messages(game.sent.splice(0)).map(d => d.op ? { op: d.op, rc: d.rc, actor: d.params?.[254], members: d.params?.[252] } : { event: d.code, sender: d.params?.[254], len: d.params?.[245]?.bytes?.length / 2 || 0 }); }
wt.parentPort.on('message', op => {
  if (!op?.dry)
    return;
  const expected = { ubct: false, Kf2K: false, uT8e: '111:444:' + op.multiId };
  if (op.dry === 'open') {
    const r = photon.RESPONDERS[225]({}, { 248: expected });
    request(226, { 255: 'room', 249: { seat: +slot }, ...(slot === '0' ? { 248: { ...expected, T9fo: 0, YinI: false } } : {}) });
    const initial = summary();
    if (slot === '1') {
      --seq;
      request(226, { 255: 'room', 249: { seat: +slot } });
    }
    wt.parentPort.postMessage(['RESULT', { master: r.rc, game: initial, retry: summary() }]);
  }
  else if (op.dry === 'messages') {
    setTimeout(() => wt.parentPort.postMessage(['RESULT', summary()]), 110);
  }
  else if (op.dry === 'send') {
    request(253, { 244: 3, 245: { bytes: (slot === '0' ? '16' : '2e').repeat(28) } });
    wt.parentPort.postMessage(['RESULT', true]);
  }
  else if (op.dry === 'disconnect') {
    game.handler.onMessage(packet(4, Buffer.alloc(0), seq++), game.rinfo);
    wt.parentPort.postMessage(['RESULT', true]);
  }
});
