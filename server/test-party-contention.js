'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { Worker, parentPort, workerData } = require('node:worker_threads');
const directory = workerData || fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uc-properties-'));
const update = require('./party-properties')(directory, { 248: [], 249: [] },
  raw => raw.length ? [{ k: 'turn', val: raw }] : []);
const row = n => Buffer.from([0x68, n]);
if (parentPort) {
  assert.ok(update(0, row(1), null, order => {
    assert.equal(order, 1);
    parentPort.postMessage('locked');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150);
    return true;
  }));
} else {
  const w = new Worker(__filename, { workerData: directory });
  const seen = [], publish = order => { seen.push(order); return true; };
  w.once('message', () => {
    assert.ok(update(0, row(2), row(1), publish), 'the second writer must see the committed first value');
    assert.equal(update(0, row(3), row(1), publish), false);
    assert.ok(update(0, row(3), row(2)));
    assert.ok(update(0, row(4), row(3), publish));
  });
  w.once('exit', code => {
    fs.rmSync(directory, { recursive: true, force: true });
    assert.equal(code, 0);
    assert.deepEqual(seen, [2, 3], 'private and rejected writes must leave no broadcast gap');
    console.log('PASS concurrent property writers and distinct stale comparison');
  });
}
