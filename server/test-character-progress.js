'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), { once } = require('node:events');
const wt = require('node:worker_threads'), { Worker, MessageChannel } = wt;
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hosted-progress-'));
const controls = [];
wt.Worker = class extends Worker {
  constructor(file, opts) {
    const { port1, port2 } = new MessageChannel();
    controls[Number(opts.env.KHUX_PARTY_SLOT)] = port1;
    super(file, { ...opts, workerData: { ...opts.workerData, progress: port2 },
      transferList: [...opts.transferList, port2], execArgv: ['--require', require.resolve('./test-fixtures/stock-progress-fixture')] });
  }
};
const { start } = require('./hosted');
wt.Worker = Worker;
const profiles = [0, 1].map(i => path.join(dir, 'profile-' + i));
const read = () => profiles.map(f => JSON.parse(fs.readFileSync(f)));
const local = require('./test-fixtures/embedded-endpoint');
const standings = require('./test-fixtures/weekly-standings');
async function cycle(name, advance) {
  const receipts = [];
  const host = await start({ ...await local(), profiles, state: path.join(dir, name), ingress: 0, log: line => receipts.push(line) });
  let guest;
  try {
    guest = await require('./hosted-client').connect({ ...await local(), ingress: host.ports.ingress });
    // Each read opens a fresh game connection, including those after the restart.
    const web = [host, guest].map(({ ports }) => require('./test-fixtures/hosted-web')({ ports, timeout: 12000 }));
    if (name.startsWith('party-')) {
      await require('./test-fixtures/party-standings')(web, controls, name);
      return;
    }
    const balances = () => Promise.all(web.map(async api => (await api.call('/user/point')).userData.userPoint.lux));
    assert.deepEqual(await balances(), advance ? [0, 0] : [404, 202]);
    const play = async (i, stageId, lux, retry) => {
      controls[i].postMessage({ stageId, lux, retry });
      return (await once(controls[i], 'message'))[0];
    };
    if (name === 'next-week') {
      await standings(web, [0, 0], [1, 2]);
      assert.equal(await play(1, 1020, 101), 303);
      assert.equal(await play(0, 1010, 101), 505);
      await standings(web, [101, 101], [1, 2]);
      assert.equal(await play(0, 1010, 101), 606, 'a fresh start must pay for a repeat play');
      await standings(web, [202, 101], [1, 2]);
      await require('./test-fixtures/party-standings')(web, controls, 'first');
      return;
    }
    if (advance) {
      assert.deepEqual(await Promise.all([play(0, 1010, 101), play(1, 1020, 202)]), [101, 202]);
      assert.deepEqual(await balances(), [101, 202]);
      assert.equal(await play(0, 1010, 101, true), 101, 'a repeated clear cannot award Lux twice');
      await standings(web, [101, 202]);
      const guestSave = fs.readFileSync(profiles[1]);
      await play(0, 1030, 303);
      assert.deepEqual(fs.readFileSync(profiles[1]), guestSave);
    }
    assert.deepEqual(await balances(), [404, 202]);
    await standings(web, [404, 202]);
    for (const slot of [0, 1]) assert.ok(receipts.some(s =>
      s.startsWith('[weekly-lux] top slot=' + slot + ' ') && s.endsWith('rows=1:404:1,2:202:2')));
    assert.deepEqual(read().map(p => p.stageScores), [{ 1010: 101, 1030: 303 }, { 1020: 202 }]);
  } finally {
    await host.close();
    await guest?.close();
    controls.forEach(p => p.close());
  }
}
async function run() {
  profiles.forEach((f, i) => fs.writeFileSync(f, JSON.stringify({ name: 'Test ' + i })));
  process.env.KHUX_REAL_NOW = '2026-12-27T20:00:00Z';
  await cycle('initial', true);
  await cycle('restarted', false);
  assert.deepEqual(read().map(p => p.lux), [404, 202]);
  process.env.KHUX_REAL_NOW = '2026-12-28T08:00:00Z';
  await cycle('next-week', false);
  await cycle('party-restored', false);
  process.env.KHUX_REAL_NOW = '2027-01-04T08:00:00Z';
  await cycle('party-new-week', false);
  console.log('PASS weekly standings, profiles, ties, repeat play and Monday rollover');
  console.log('PASS overlapping stock stage saves, independent balances, reconnect and clean host restart');
}
run().finally(() => fs.rmSync(dir, { recursive: true, force: true }))
  .catch(e => { console.error(e); process.exitCode = 1; });
