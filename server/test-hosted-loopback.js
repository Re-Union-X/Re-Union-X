'use strict';
const assert = require('node:assert/strict'), net = require('node:net');
const { settings, lifetime } = require('./hosted-loopback');
async function check() {
  const occupied = net.createServer(), first = net.createServer(), group = lifetime();
  try {
    await new Promise(resolve => occupied.listen(0, '127.0.0.1', resolve));
    await group.bind(first, 0);
    assert.equal(first.address().address, '127.0.0.1');
    await assert.rejects(group.bind(net.createServer(), occupied.address().port));
    await group.close();
    assert.equal(first.listening, false, 'failure must release earlier game listeners');
    assert.equal(occupied.listening, true);
    assert.throws(() => settings({ address: 'example.invalid' }));
    assert.throws(() => settings({ photon: 'socket' }));
    assert.throws(() => settings({ ingress: 0 }));
    assert.throws(() => settings({ https: 70000 }));
    assert.equal(settings({}).photon, 5055);
    assert.equal(settings({ ingress: 0 }, true).ingress, 0);
    console.log('PASS fixed interface, occupied port cleanup and invalid setting rejection');
  } finally { occupied.close(); if (first.listening) first.close(); }
}
check().catch(e => { console.error(e); process.exitCode = 1; });
