'use strict';
const http2 = require('node:http2');
const frames = require('./hosted-frames');

// The operator supplies an exclusive private path to this loopback endpoint.
// A single connection owns the guest. A lost game stream ends that run.
module.exports = (group, web, receive, count = () => {}) => {
  const listener = http2.createServer({ settings: { maxConcurrentStreams: 64 } });
  let owner, send, sockets = 0;
  listener.on('session', session => {
    if (group.stopped) return session.destroy();
    session.on('error', () => session.destroy());
    session.on('close', group.add(() => session.destroy()));
    session.setTimeout(10000, () => session.destroy());
  });
  listener.on('stream', (stream, headers) => {
    stream.on('error', () => stream.destroy());
    const session = stream.session, path = headers[':path'];
    const decline = () => { stream.respond({ ':status': 409 }); stream.end(); };
    if (group.stopped || headers[':method'] !== 'POST') return decline();
    if (!owner && path === '/uc/game') {
      owner = session;
      owner.setTimeout(0);
      stream.on('close', () => group.close('client-left'));
      stream.on('end', () => stream.destroy());
      send = frames(stream, receive);
      stream.respond({ ':status': 200, 'x-union-cross': '1', 'x-union-cross-web': web.https ? 'both' : 'http' });
      count(++sockets);
      return;
    }
    if (owner !== session || !['/uc/http', '/uc/https'].includes(path) || !web[path.slice(4)])
      return decline();
    stream.respond({ ':status': 200 });
    count(++sockets);
    stream.on('close', () => count(--sockets));
    // Keep the outer stream handle out of the game's ordinary HTTP parser.
    const socket = require('node:stream').Duplex.from({ readable: stream, writable: stream });
    socket.setTimeout = (...args) => { stream.setTimeout(...args); return socket; };
    socket.setNoDelay = socket.setKeepAlive = () => socket;
    socket.on('error', () => stream.destroy());
    stream.on('close', () => socket.destroy());
    web[path.slice(4)].emit('connection', socket);
  });
  return { listener, send: (id, packet) => send?.(id, packet) };
};
