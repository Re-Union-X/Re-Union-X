'use strict';
// A real worker receives the normal launcher data. Port zero skips socket startup.
const { parentPort } = require('node:worker_threads');
const photon = require('../photon');
const actor = Number(process.env.KHUX_PARTY_SLOT) + 1;
const expected = { ubct: false, Kf2K: false, uT8e: '12:4:7' };
const name = 'spring-room', address = { address: '127.0.0.1', port: 3000 + actor };
let game;
function connect() {
  const sent = [], clocks = [], events = [], channels = [], metadata = [];
  const handler = photon.createHandler((_, line) => {
    if (/^\[party-(input|time|sync)\]/.test(line)) metadata.push(line);
    if (line?.startsWith('[party-clock]')) clocks.push({ line });
    if (line?.startsWith('[party-channel]')) channels.push(line);
  }, data => {
    const clock = clocks.at(-1);
    if (clock && clock.sent === undefined) clock.sent = data.readUInt32BE(4);
    for (let offset = 12; offset < data.length;) {
      const size = data.readUInt32BE(offset + 4);
      const type = data[offset];
      if (type === 8) events.push([type, data[offset + 1], data[offset + 2], data.readUInt32BE(offset + 8)]);
      if (type === 6 || type === 7) {
        const m = photon.decodeMessage(data.subarray(offset + (type === 7 ? 16 : 12), offset + size));
        if (m.code === 3) events.push([type, data[offset + 1], data[offset + 2], data.readUInt32BE(offset + 8),
          type === 7 ? data.readUInt32BE(offset + 12) : null, m.params[254], m.params[245]]);
        if (m.op === 226) sent.push([m.rc, m.params[254]]);
      }
      offset += size;
    }
  });
  let seq = 0, last;
  const issue = (kind, payload = Buffer.alloc(0), channel = 0) => {
    const message = Buffer.alloc(24 + payload.length);
    message[3] = 1; message[12] = kind; message[13] = channel; message[14] = kind === 7 ? 0 : 1;
    message.writeUInt32BE(12 + payload.length, 16);
    message.writeUInt32BE(kind === 7 ? (channel ? 0 : seq) : ++seq, 20);
    payload.copy(message, 24);
    last = message;
    handler.onMessage(message, address);
  };
  issue(2, Buffer.alloc(2));
  const peer = handler.peers.values().next().value;
  peer.role = 'game';
  const params = { 255: name, 249: { actor } };
  if (actor === 1) params[248] = { ...expected, T9fo: 0 };
  issue(6, Buffer.concat([Buffer.from([0xf3, 2, 226]), photon.wParams(params)]));
  return { issue, peer, sent, clocks, events, channels, metadata, repeat: () => handler.onMessage(last, address) };
}
parentPort.on('message', action => {
  if (action === 'find') {
    const r = photon.RESPONDERS[225]({}, { 248: expected });
    return parentPort.postMessage([r.rc]);
  }
  if (action === 'join') game = connect();
  if (action === 'clock') return parentPort.postMessage([game.clocks]);
  if (action === 'time') game.issue(12, Buffer.alloc(0), 20);
  if (action === 'metadata') return parentPort.postMessage([game.metadata]);
  if (action === 'channels') return parentPort.postMessage([game.channels]);
  if (action === 'event') return parentPort.postMessage([game.events.shift()]);
  if (action === 'barrier') return parentPort.postMessage([game.peer.outSeq[0]]);
  if (action.type) {
    const prefix = Buffer.alloc(action.type === 7 ? 4 : 0);
    if (prefix.length) prefix.writeUInt32BE(action.seq);
    const params = photon.wParams({ 244: 3, 245: action.tag, 246: action.group ?? 0 });
    game.issue(action.type, Buffer.concat([prefix, Buffer.from([0xf3, 2, 253]), params]), action.channel);
  }
  if (action === 'repeat') game.repeat();
  if (action === 'timeout') game.peer.pendingParty.at = Date.now() - 10001;
  if (action === 'disconnect') game.issue(4);
  if (action === 'poll' || action === 'timeout') game.issue(5);
  parentPort.postMessage([game.sent.splice(0)]);
});
