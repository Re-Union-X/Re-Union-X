'use strict';
const assert = require('node:assert/strict');
const pair = require('./test-fixtures/hosted-pair');
const timer = setTimeout(() => { throw Error('game startup timed out'); }, 8000);
pair(async ({ h, g, log, handlers }) => {
  assert.ok(log.includes('[hosted] ready players=2 handlers=1'), 'one host must own both players');
  assert.ok(!log.join('').includes('fixture diagnostics'));
  const guest = await require('./test-fixtures/hosted-peer')(g, handlers[0], 'game');
  try {
    guest.issue(6, 226, { 248: { T9fo: 1, ubct: true } });
    assert.equal((await guest.take(m => m.op === 226)).rc, 32764);
    const denial = log.find(line => line.endsWith('response to op 226: rc 32764, 0 events'));
    assert.ok(denial, 'record the protected party panel fallback without user data');
    const { safe } = require('./hosted-record');
    assert.ok(!safe(denial + ' extra'));
    assert.ok(!safe(denial.replace('32764', '0')));
  } finally { guest.close(); }
  await g.close();
  assert.equal(await h.closed, 'client-left');
  assert.ok(log.includes('[hosted] closed players=0 handlers=0 connections=0'));
  console.log('PASS host startup, guest departure and shutdown of both contexts');
}).finally(() => clearTimeout(timer)).catch(e => { console.error(e); process.exitCode = 1; });
