'use strict';
const assert = require('node:assert/strict');
const { MessageChannel } = require('node:worker_threads');
const { port1, port2 } = new MessageChannel();
const create = require('./quest-support'), { safe } = require('./hosted-record');
const make = (supportUserId, medalId) => ({ supportUserId,
  userMedal: { userMedalId: 7, medalId }, userSkills: [{ userMedalId: 7, skillId: medalId + 1 }] });
let party = { generation: 'abc', party: { partyId: 1 }, users: [{}, { partyApplicantId: 11 }] };
let a = make(1, 71), b = make(2, 81);
const log = [], options = { view: () => party, print: line => log.push(line) };
try {
  const h = create(() => a, { ...options, port: port1, id: 1 });
  const g = create(() => b, { ...options, port: port2, id: 2 });
  h.publish(); g.publish();
  assert.deepEqual(h.select(2, 1010, () => a), []); // no offered loan yet
  assert.deepEqual(h.list(a).map(u => u.supportUserId), [2, 1]);
  assert.deepEqual(g.list(b).map(u => u.supportUserId), [1, 2]);
  assert.equal(h.select('2', 1010, () => a)[0].userSkills[0].skillId, 82);
  assert.equal(g.select(1, 1010, () => b)[0].userMedal.medalId, 71);
  assert.deepEqual(h.select(1, 1010, () => a), [a]);
  assert.deepEqual(h.select(3, 1010, () => a), []);
  b = make(2, 91); g.publish();
  assert.deepEqual(h.select(2, 1010, () => a), []);
  h.list(a); party.users[1].partyApplicantId++;
  assert.deepEqual(h.select(2, 1010, () => a), []);
  assert.deepEqual(g.list(null).map(u => u.supportUserId), [1]);
  b = null; g.publish();
  assert.deepEqual(h.list(a), [a]);
  party = null;
  assert.deepEqual(g.list(b), []);
  assert.deepEqual(g.select(1, 1010, () => b), []);
  assert.ok(log.length && log.every(safe));
  assert.ok(log.includes('[quest-support] start slot=0 owner=2 userMedal=7 medal=81 stage=1010'));
  assert.ok(!safe(log[0] + ' name=Test'));
  console.log('PASS support ownership, equal inventory IDs, skill, eligibility, stale selection and safe receipts');
} finally { port1.close(); port2.close(); }
