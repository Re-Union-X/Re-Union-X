'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { makeMulti } = require('./multi'), lobby = require('./party-lobby');
const { AsyncLocalStorage } = require('node:async_hooks');
const role = require('./party-waiting').role || new AsyncLocalStorage();
const launch = require('./party-launch');
const directory = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hosted-stage-'));
require('./test-fixtures/lobby-party')(directory)('maples', 5);
const row = { multiId: 7, start: '2020-01-01 00:00:00', end: '2020-01-07 23:00:00',
  stageStartId: [42], stageEndId: [43], weight: [1] };
const tables = {
  multiStage: [42, 43].map(id => ({ multiStageId: id, validTimemission: 1,
    timemissionStartId: [id * 10], timemissionEndId: [id * 10] })),
  multiTimemission: [420, 430].map(timemissionId => ({ timemissionId })),
};
const slots = ['0', '1'].map((slot, i) => {
  const c = { directory, slot }, player = { multiRoomSeq: i ? 14 : 1 };
  const run = fn => role.run(c, fn);
  const file = path.join(directory, 'profile-' + slot);
  const api = makeMulti({ player, send: (_, status, body) => ({ status, body }), ret: () => ({}),
    masterRows: t => tables[t] || [], rnd: () => i * 0.99, stageTreasures: stage => [{ stage, i }],
    serverTime: () => '2020-01-03 12:00:00', schedule: () => ({ events: [{ eventKey: 'spring', rows: [row] }] }),
    savePlayer: () => fs.writeFileSync(file, JSON.stringify(player)) });
  const cur = api.current();
  lobby.change(cur, lobby.state(cur, c).scope, 'ready', c);
  return { run, read: () => JSON.parse(fs.readFileSync(file)), create: () =>
    run(() => api.respond('multicreate', {}, { multiId: 7, slot: String(1 - i) })) };
});
async function check() {
  const [h, g] = slots.map(s => s.create());
  assert.deepEqual([h.status, g.status], [200, 200]);
  const choice = r => [r.body.multiRoomId, r.body.multiStageId, r.body.timeMissionIds];
  assert.deepEqual(choice(g), choice(h), 'one host must choose the same stage for both contexts');
  assert.deepEqual(choice(h), [2, 42, [420]]);
  assert.deepEqual(slots.map(s => s.read().multiRoomSeq), [2, 15]);
  assert.deepEqual([h, g].map(r => r.body.userTreasures[0].i), [0, 1]);
  await Promise.all(slots.map((s, i) => s.run(async () => {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(launch.local().actor, i + 1);
  })));
  assert.equal(launch.local(), null);
  console.log('PASS interleaved stage requests, two save callbacks and async actor ownership');
}
check().finally(() => fs.rmSync(directory, { recursive: true, force: true }))
  .catch(e => { console.error(e); process.exitCode = 1; });
