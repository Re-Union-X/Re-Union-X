'use strict';
const http2 = require('node:http2'), net = require('node:net'), dgram = require('node:dgram');
const { address, settings, lifetime } = require('./hosted-loopback');
const frames = require('./hosted-frames');

async function connect(options = {}) {
  const ports = settings(options), group = lifetime(), peers = [];
  const stop = () => group.close('link-lost');
  let session, send, room;
  const open = kind => session.request({ ':method': 'POST', ':path': '/uc/' + kind }, { endStream: false });
  function web(kind, socket) {
    socket.on('error', () => socket.destroy());
    if (!send || group.stopped || session.closed || session.destroyed) return socket.destroy();
    const channel = open(kind);
    socket.on('close', group.add(() => socket.destroy()));
    socket.on('close', () => channel.destroy());
    channel.on('error', () => socket.destroy());
    channel.on('close', () => socket.destroy());
    channel.on('response', h => {
      if (h[':status'] !== 200) return socket.destroy();
      socket.pipe(channel).pipe(socket);
    });
  }
  try {
    for (const key of ports.https === null ? ['http'] : ['http', 'https']) {
      ports[key] = await group.bind(net.createServer(s => web(key, s)), ports[key]);
    }
    const udp = dgram.createSocket('udp4');
    ports.photon = await group.bind(udp, ports.photon);
    udp.on('message', (data, from) => {
      if (!send || group.stopped || from.address !== address || !data.length) return;
      let id = peers.indexOf(from.port) + 1;
      if (!id && peers.length < 64) id = peers.push(from.port);
      if (id) send(id, data);
    });
    session = http2.connect('http://' + address + ':' + ports.ingress);
    group.add(() => new Promise(resolve => {
      if (!send || session.destroyed || session.closed) { session.destroy(); return resolve(); }
      const timeout = setTimeout(() => { session.destroy(); resolve(); }, 1000);
      session.close(() => { clearTimeout(timeout); resolve(); });
      if (room && !room.destroyed) room.end();
    }));
    session.on('error', stop).on('close', stop).on('goaway', stop);
    room = open('game');
    room.on('end', stop).on('error', stop).on('close', stop);
    const timeout = setTimeout(stop, 10000);
    group.add(() => clearTimeout(timeout));
    const response = new Promise(resolve => room.once('response', resolve));
    const head = await Promise.race([response, group.closed]);
    clearTimeout(timeout);
    if (group.stopped || head[':status'] !== 200 || head['x-union-cross'] !== '1') throw Error('Unavailable');
    if ((head['x-union-cross-web'] === 'http') !== (ports.https === null)) throw Error('Web service mismatch');
    send = frames(room, (id, packet) => {
      if (peers[id - 1] && !group.stopped) udp.send(packet, peers[id - 1], address);
    });
    return { ports, close: group.close, closed: group.closed };
  } catch {
    await group.close();
    throw Error('Game connection unavailable or local endpoint occupied');
  }
}
module.exports = { connect };
if (require.main === module) require('./hosted-loopback').run(connect, false);
