'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Worker = require('./test-fixtures/hosted-fixture-worker');
const { MessageChannel } = require('node:worker_threads');
const { once } = require('node:events');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hosted-player-'));
async function check() {
  const profiles = [0, 1].map(i => path.join(dir, 'player-' + i));
  for (const f of profiles) fs.writeFileSync(f, '{"points":5}');
  const env = require('./hosted-profiles')({ profiles, state: path.join(dir, 'test') });
  const { port1, port2 } = new MessageChannel();
  const worker = new Worker(require.resolve('./hosted-player'), { env: { ...process.env, ...env[1] }, stdout: true, stderr: true,
    workerData: { hostedPlayer: true, bridge: port2, ports: { ingress: 0 } }, transferList: [port2] });
  try {
    const [m] = await once(worker, 'message');
    assert.ok(m.ready?.ingress > 0, 'a remote player must have one hosted ingress');
    assert.deepEqual(Object.keys(m.ready), ['ingress']);
    console.log('PASS isolated guest context provides only the common game ingress');
  } finally { await worker.terminate(); port1.close(); }
}
check().finally(() => fs.rmSync(dir, { recursive: true, force: true }))
  .catch(e => { console.error(e); process.exitCode = 1; });
