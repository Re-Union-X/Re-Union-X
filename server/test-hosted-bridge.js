'use strict';
const assert = require('node:assert/strict');
const { MessageChannel } = require('node:worker_threads');
const seats = new Map();
const bridge = require('./party-bridge')(seats, a => { if (a) a.closed = true; });
const roles = ['0', '1'].map(slot => {
  const c = { slot, directory: 'fixture' };
  const { port1, port2 } = new MessageChannel();
  bridge.attach(port2, true, c);
  const worker = require('./party-bridge')(new Map(), () => {});
  worker.attach(port1, false, c);
  return { c, worker, port1, port2 };
});
try {
  const ticket = { id: 'common', attempts: ['oak', 'elm'] };
  for (const { c, worker } of roles) worker.select(c, ticket);
  for (const { c } of roles.slice().reverse()) bridge.drain(c);
  assert.equal(seats.size, 2, 'one game handler must receive both player workers');
  assert.deepEqual(roles.map(({ c }) => seats.get(c.slot).actor), [1, 2]);
  const original = seats.get('0');
  roles[1].port1.postMessage({ slot: '0', ticket: null });
  bridge.drain(roles[1].c);
  assert.equal(seats.get('0'), original);
  roles[1].worker.select(roles[1].c, null);
  bridge.drain(roles[1].c);
  assert.equal(seats.size, 1);
  assert.equal(original.closed, undefined);
  console.log('PASS two isolated player workers share one game handler');
} finally {
  for (const { port1, port2 } of roles) { port1.close(); port2.close(); }
}
