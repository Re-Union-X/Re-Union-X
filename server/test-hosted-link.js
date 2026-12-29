'use strict';
const assert = require('node:assert/strict'), { once } = require('node:events');
const http = require('node:http'), dgram = require('node:dgram');
const { lifetime, address } = require('./hosted-loopback');
const { connect } = require('./hosted-client');
function request(port) {
  return new Promise((resolve, reject) => {
    http.get({ host: address, port, path: '/web/multi', agent: false, timeout: 2000 }, res => {
      let text = '';
      res.on('data', b => { text += b; }).on('end', () => resolve(text));
    }).on('error', reject).on('timeout', function () { this.destroy(); });
  });
}
async function check() {
  const group = lifetime();
  const service = key => http.createServer((req, res) => res.end(key + req.url));
  // Synthetic web endpoints exercise routing only. The secure service is a stand-in here.
  const web = { http: service('a'), https: service('b') };
  const guest = require('./hosted-ingress')(group, web, (id, data) => guest.send(id, data));
  let client;
  try {
    const ingress = await group.bind(guest.listener, 0);
    const settings = { http: 0, https: 0, photon: 0, ingress };
    client = await connect(settings);
    await assert.rejects(connect(settings), 'a second client cannot take the guest seat');
    const { ports } = client;
    const results = await Promise.all([request(ports.http), request(ports.https), request(ports.http)]);
    assert.deepEqual(results, ['a/web/multi', 'b/web/multi', 'a/web/multi']);
    await Promise.all(['first', 'second'].map(async text => {
      const s = dgram.createSocket('udp4');
      try {
        await new Promise(resolve => s.bind(0, address, resolve));
        const incoming = once(s, 'message');
        s.send(Buffer.from(text), ports.photon, address);
        assert.equal((await incoming)[0].toString(), text);
      } finally { s.close(); }
    }));
    await group.close();
    assert.equal(await client.closed, 'link-lost');
    console.log('PASS client-only IPv4 game channels, concurrent sockets, second guest refusal and host shutdown');
  } finally { await client?.close(); await group.close(); }
}
const timer = setTimeout(() => { throw Error('link timeout'); }, 8000);
check().finally(() => clearTimeout(timer)).catch(e => { console.error(e.name, e.code, e.message); process.exitCode = 1; });
