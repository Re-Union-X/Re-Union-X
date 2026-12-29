'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const schema = require('../recon/out/master_types_ww431.json');
const blank = name => Object.fromEntries(schema[name].map(([key, type]) =>
  [key, type.startsWith('string') ? '' : type.includes('[') ? [] : 0]));
const burst = [
  { ...blank('burst'), burstId: 0 },
  { ...blank('burst'), burstId: 101, motionId: 10016, name: 'active' },
  { ...blank('burst'), burstId: 2147483647, motionId: 10016, name: 'occupied' },
];
const medal = [
  { ...blank('medal'), medalId: 1, validBurst: 0, burstId: 0, name: 'stock' },
  { ...blank('medal'), medalId: 2, validBurst: 0, burstId: 0, name: 'support' },
  { ...blank('medal'), medalId: 3, validBurst: 1, burstId: 101, name: 'active' },
];
function projection() {
  const t = require('./server')._test, now = Date.now();
  const rows = { burst: t.servedMasterRows('burst', now), medal: t.servedMasterRows('medal', now) };
  const revision = t.masterRevisionNow();
  const size = masterRevision => {
    let body;
    t.respondResourceSize({ writeHead() {}, end(data) { body = JSON.parse(data.toString()); } },
      { masterRevision, resourceRevision: 1000000000 });
    return body.size;
  };
  return { rows, revision, hosted: require('./hosted-record').hosted,
    currentSize: size(revision), oldSize: size(revision - 1),
    futureSize: size(revision + 1) };
}
if (!isMainThread) {
  try { parentPort.postMessage({ result: projection() }); }
  catch (e) { parentPort.postMessage({ error: e.message }); }
} else {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'r13-burst-served-'));
  fs.chmodSync(root, 0o700);
  for (const [name, rows] of Object.entries({ burst, medal }))
    fs.writeFileSync(path.join(root, name + '.json'), JSON.stringify(rows), { mode: 0o600 });
  const base = { ...process.env, KHUX_MASTER_DIR: root, KHUX_REVISION: '117',
    KHUX_REAL_NOW: '2026-12-28T12:00:00Z' };
  const worker = slot => new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { hostedPlayer: true },
      env: { ...base, KHUX_PARTY_SLOT: slot, KHUX_SAVE: path.join(root, 'save-' + slot + '.json') },
      stdout: true, stderr: true });
    w.stdout.resume(); w.stderr.resume();
    w.on('message', m => {
      if (m.error || m.result) {
        if (m.error) reject(Error(m.error)); else resolve(m.result);
        w.terminate();
      }
    });
    w.on('error', reject);
  });
  (async () => {
    try {
      Object.assign(process.env, base, { KHUX_SAVE: path.join(root, 'save-standalone.json') });
      delete process.env.KHUX_PARTY_SLOT;
      const solo = projection(), [host, guest] = await Promise.all([worker('0'), worker('1')]);
      const jp = require('./jp-voices'), voices = process.env.KHUX_JP_VOICES === '1';
      assert.deepEqual(solo.rows.burst, jp.servedBurstRows(burst, voices));
      assert.deepEqual(solo.rows.medal, jp.servedMedalRows(medal, burst, voices));
      assert.equal(solo.hosted, false);
      assert.equal(solo.revision, 11709064);
      assert.equal(solo.currentSize, 0);
      assert(solo.oldSize > 0 && solo.futureSize > 0);
      for (const paired of [host, guest]) {
        assert.equal(paired.hosted, true);
        assert.equal(paired.currentSize, 0);
        assert(paired.oldSize > 0 && paired.futureSize > 0);
      }
      assert.equal(host.rows.burst.some(row => row.burstId === 0), false,
        'hosted burst ID zero remains served');
      assert.equal(host.revision, guest.revision);
      assert(host.revision > solo.revision);
      for (const paired of [host, guest]) {
        const moved = paired.rows.burst.filter(row => !burst.some(source => source.burstId === row.burstId));
        assert.equal(paired.rows.burst.some(row => row.burstId === 0), false);
        assert.equal(moved.length, 1);
        assert(Number.isInteger(moved[0].burstId) && moved[0].burstId > 0 && moved[0].burstId < 2147483647);
        assert.deepEqual({ ...moved[0], burstId: 0 }, burst[0]);
        for (const id of [1, 2]) {
          const row = paired.rows.medal.find(m => m.medalId === id);
          assert.equal(row.validBurst, 0);
          assert.equal(row.burstId, moved[0].burstId);
        }
        assert.deepEqual(paired.rows.burst.filter(row => row.burstId !== moved[0].burstId),
          jp.servedBurstRows(burst.slice(1), voices));
        assert.equal(paired.rows.medal.find(row => row.medalId === 3).burstId, 101);
      }
      assert.deepEqual(host.rows, guest.rows);
      for (const [name, rows] of Object.entries({ burst, medal }))
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, name + '.json'))), rows);
      console.log('PASS hosted burst lookup, standalone rows, matching revisions and ordinary refresh');
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
