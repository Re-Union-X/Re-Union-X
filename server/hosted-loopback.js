'use strict';
const address = '127.0.0.1';
// The embedded companion supplies its own loopback origins and may have
// only HTTP. A partial or complete certificate installation stays on the
// normal two-service path.
function embeddedHttp(http) {
  const origin = 'http://' + address + ':' + http;
  const env = process.env;
  if (!http || env.KHUX_HTTP_PORT !== String(http) ||
      env.KHUX_PUBLIC_URL !== origin || env.KHUX_SESSION_BASE !== origin) return false;
  const fs = require('node:fs'), path = require('node:path');
  return ['server.crt', 'server.key'].every(file => {
    try { fs.lstatSync(path.join(__dirname, 'certs', file)); return false; }
    catch (e) { return e.code === 'ENOENT'; }
  });
}
function settings(options, host = false) {
  const ports = { http: 80, https: 443, photon: 5055, ingress: 15555 };
  for (const [name, value] of Object.entries(options)) {
    if (host && ['profiles', 'state', 'log'].includes(name)) continue;
    if (!Object.hasOwn(ports, name) || !Number.isInteger(value) || value > 65535 ||
        value < 0 || (!value && name === 'ingress' && !host)) throw Error('Invalid game endpoint');
    ports[name] = value;
  }
  if (embeddedHttp(ports.http)) ports.https = null;
  return ports;
}
function lifetime() {
  const cleanup = new Set();
  let settle, stopped = false;
  const closed = new Promise(resolve => { settle = resolve; });
  const add = fn => {
    if (stopped) { fn(); throw Error('Game endpoint already closed'); }
    cleanup.add(fn);
    return () => cleanup.delete(fn);
  };
  function close(reason = 'closed') {
    if (!stopped) {
      stopped = true;
      const tasks = [...cleanup].reverse().map(fn => Promise.resolve().then(fn));
      cleanup.clear();
      Promise.allSettled(tasks).then(() => settle(reason));
    }
    return closed;
  }
  async function bind(socket, port) {
    if (stopped) throw Error('Game endpoint already closed');
    const method = socket.listen ? 'listen' : 'bind';
    await new Promise((resolve, reject) => {
      socket.once('error', reject);
      socket[method](port, address, () => {
        socket.removeListener('error', reject);
        socket.on('error', () => close('listener-failed'));
        resolve();
      });
    });
    add(() => new Promise(resolve => socket.close(resolve)));
    return socket.address().port;
  }
  return { add, bind, close, closed, get stopped() { return stopped; } };
}
module.exports = { address, settings, lifetime, embeddedHttp };

// Keep the stock local game ports. The private guest ingress has no remote address option.
module.exports.run = async (open, host) => {
  const args = process.argv.slice(2);
  const usage = host ? 'node hosted.js LEADER_SAVE GUEST_SAVE NEW_RUN_DIRECTORY' : 'node hosted-client.js';
  try {
    if (args.length !== (host ? 3 : 0)) throw Error('Unexpected arguments');
    const options = host ? { profiles: args.slice(0, 2), state: args[2] } : {};
    for (const key of ['http', 'https', 'photon']) {
      const value = process.env['KHUX_' + key.toUpperCase() + '_PORT'];
      if (value !== undefined) {
        if (!/^[1-9][0-9]{0,4}$/.test(value)) throw Error('Invalid game port');
        options[key] = Number(value);
      }
    }
    const game = await open(options);
    if (!host) console.log('[client] connected');
    const stop = () => game.close();
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
    const result = await game.closed;
    if (!host) console.log('[client] closed');
    if (result !== 'closed' && result !== 'client-left') process.exitCode = 1;
  } catch {
    console.error('Unable to start the game endpoint. Check the private link, game files and ports.');
    console.error(usage);
    process.exitCode = 1;
  }
};
