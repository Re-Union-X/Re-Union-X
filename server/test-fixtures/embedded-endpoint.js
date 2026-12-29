'use strict';
const net = require('node:net'), { once } = require('node:events');
module.exports = async () => {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const base = 'http://127.0.0.1:' + port;
  Object.assign(process.env, { KHUX_PUBLIC_URL: base, KHUX_SESSION_BASE: base, KHUX_HTTP_PORT: String(port) });
  return { http: port, https: 0, photon: 0 };
};
