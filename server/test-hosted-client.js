'use strict';
const assert = require('node:assert/strict'), http2 = require('node:http2');
const { lifetime } = require('./hosted-loopback'), { connect } = require('./hosted-client');
async function check() {
  const group = lifetime(), wrong = http2.createServer();
  wrong.on('session', s => s.on('close', group.add(() => s.destroy())));
  let attempt = 0;
  wrong.on('stream', stream => {
    if (++attempt === 2) return stream.session.destroy();
    stream.respond({ ':status': 200 });
    stream.end();
  });
  try {
    const ingress = await group.bind(wrong, 0);
    const open = () => connect({ ingress, http: 0, https: 0, photon: 0 });
    await assert.rejects(open(), 'an unrelated successful response cannot establish the game connection');
    await assert.rejects(open(), 'the game connection cannot start on a broken link');
    assert.equal(attempt, 2);
    console.log('PASS wrong service and early disconnect both refuse client startup');
  } finally { await group.close(); }
}
check().catch(e => { console.error(e); process.exitCode = 1; });
