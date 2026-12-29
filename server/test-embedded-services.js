'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { start } = require('./hosted'), { connect } = require('./hosted-client');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hosted-http-'));

// Run in a disposable stock build with matching tables and no web certificates.
const endpoint = require('./test-fixtures/embedded-endpoint');
async function run() {
  const profiles = [0, 1].map(i => path.join(dir, 'profile-' + i));
  profiles.forEach((f, i) => fs.writeFileSync(f, JSON.stringify({ name: 'Test ' + i, unionId: 1 })));
  const local = { ...await endpoint(), ingress: 0 };
  const open = name => start({ profiles, state: path.join(dir, name), ...local, log: () => {} });
  let host, guest;
  try {
    const base = process.env.KHUX_SESSION_BASE;
    process.env.KHUX_SESSION_BASE = 'https://127.0.0.1';
    await assert.rejects(open('strict'), 'the regular host still needs both web services');
    process.env.KHUX_SESSION_BASE = base;
    host = await open('embedded');
    assert.equal(host.ports.https, null);
    guest = await connect({ ...await endpoint(), ingress: host.ports.ingress });
    assert.equal(guest.ports.https, null);
    const owners = await Promise.all([host, guest].map(async ({ ports }) => {
      const page = await require('./test-fixtures/hosted-web')({ ports, timeout: 12000 }).call('/user/support');
      return page.supportUser.supportUserId;
    }));
    assert.deepEqual(owners, [1, 2]);
    console.log('PASS two embedded loopback HTTP profiles and strict default web startup');
  } finally {
    await guest?.close();
    await host?.close();
  }
}
run().finally(() => fs.rmSync(dir, { recursive: true, force: true }))
  .catch(e => { console.error(e); process.exitCode = 1; });
