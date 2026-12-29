'use strict';
const assert = require('node:assert/strict'), http2 = require('node:http2');
const { once } = require('node:events'), { lifetime } = require('./hosted-loopback');
const ingress = require('./hosted-ingress');
async function check() {
  const group = lifetime(), sessions = [], web = { emit: () => assert.fail('unexpected game socket') };
  try {
    const service = ingress(group, { http: web, https: web }, () => {});
    const port = await group.bind(service.listener, 0);
    function join() {
      const s = http2.connect('http://127.0.0.1:' + port);
      sessions.push(s);
      return s;
    }
    async function post(s, path) {
      const stream = s.request({ ':method': 'POST', ':path': path });
      stream.on('error', () => {});
      const [headers] = await once(stream, 'response');
      return headers[':status'];
    }
    const a = join(), b = join();
    assert.equal(await post(b, '/uc/http'), 409, 'a web connection needs the dedicated game channel');
    assert.equal(await post(a, '/uc/game'), 200);
    assert.equal(await post(a, '/uc/other'), 409);
    assert.equal(await post(b, '/uc/game'), 409);
    assert.equal(await post(b, '/uc/https'), 409);
    a.destroy();
    assert.equal(await group.closed, 'client-left');
    console.log('PASS only the connected guest can reach the two fixed game services');
  } finally { for (const s of sessions) s.destroy(); await group.close(); }
}
check().catch(e => { console.error(e); process.exitCode = 1; });
