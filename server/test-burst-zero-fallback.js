'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const schema = require('../recon/out/master_types_ww431.json');
const blank = name => Object.fromEntries(schema[name].map(([key, type]) =>
  [key, type.startsWith('string') ? '' : type.includes('[') ? [] : 0]));
if (!isMainThread) {
  try {
    const t = require('./server')._test;
    parentPort.postMessage({ burst: t.servedMasterRows('burst', Date.now()),
      medal: t.servedMasterRows('medal', Date.now()) });
  } catch (e) { parentPort.postMessage({ error: e.message }); }
} else {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'r13-burst-fallback-'));
  fs.chmodSync(root, 0o700);
  const active = { ...blank('burst'), burstId: 101, motionId: 10016, name: 'active' };
  const zero = { ...blank('burst'), burstId: 0 };
  const stock = { ...blank('medal'), medalId: 1, validBurst: 0, burstId: 0, name: 'stock' };
  const missing = { ...blank('medal'), medalId: 2, name: 'missing' };
  delete missing.burstId;
  async function scenario(name, burst, medal) {
    const dir = path.join(root, name);
    fs.mkdirSync(dir, { mode: 0o700 });
    for (const [table, rows] of Object.entries({ burst, medal }))
      fs.writeFileSync(path.join(dir, table + '.json'), JSON.stringify(rows), { mode: 0o600 });
    const result = await new Promise((resolve, reject) => {
      const w = new Worker(__filename, { workerData: { hostedPlayer: true },
        env: { ...process.env, KHUX_MASTER_DIR: dir, KHUX_PARTY_SLOT: '0',
          KHUX_SAVE: path.join(dir, 'save.json') }, stdout: true, stderr: true });
      w.stdout.resume(); w.stderr.resume();
      w.on('message', message => { resolve(message); w.terminate(); });
      w.on('error', reject);
    });
    if (result.error) throw Error(name + ': ' + result.error);
    return result;
  }
  (async () => {
    try {
      const noZero = await scenario('no-zero', [active], [stock]);
      assert.deepEqual(noZero.burst, [active]);
      assert.equal(noZero.medal[0].burstId, 0);
      const legitimate = { ...zero, motionId: 10016, name: 'real' };
      const nonblank = await scenario('nonblank-zero', [legitimate, active], [stock]);
      assert.deepEqual(nonblank.burst, [legitimate, active]);
      assert.equal(nonblank.medal[0].burstId, 0);
      const missingId = await scenario('missing-id', [zero, active], [stock, missing]);
      assert.equal(missingId.burst.some(row => row.burstId === 0), false);
      assert(Number.isInteger(missingId.burst.find(row => row.motionId === 0).burstId));
      assert.equal(Object.hasOwn(missingId.medal[1], 'burstId'), false);
      console.log('PASS hosted burst fallback and incomplete lookup fields');
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
