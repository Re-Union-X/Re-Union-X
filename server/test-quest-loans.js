'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { once, EventEmitter } = require('node:events');
const { Worker, workerData, MessageChannel, parentPort } = require('node:worker_threads');

// Use the stock
// HTTP support list and stage handler without starting any network listeners.
function player() {
  const server = require('./server'), t = server._test;
  let http;
  server.start((kind, service) => { if (kind === 'http') http = service; });
  const call = (fn, body) => {
    let result;
    fn({ writeHead(status) { assert.equal(status, 200); }, end(b) { result = JSON.parse(b); } }, body);
    return result;
  };
  call(t.respondUserCreate, { name: 'Test ' + process.env.KHUX_PARTY_SLOT, unionId: 1 });
  const start = id => call(t.respondStageStart, { stageId: 1010, supportUserId: id, userKeybladeId: 1 });
  function list(res) {
    const req = Object.assign(new EventEmitter(), { url: '/stage/support/list', headers: {}, method: 'GET' });
    http.emit('request', req, res);
    req.emit('end');
  }
  parentPort.on('message', ({ share, borrow, remove }) => {
    if (share !== undefined) {
      t.player.supportUserMedalId = share;
      if (remove) t.player.medalState = { [share]: { removed: true } };
      start(0); // persist a changed selection through a normal save
      return parentPort.postMessage({ result: 'saved' });
    }
    const data = borrow === undefined ? call(list) : start(borrow);
    const users = data.supportUsers.map(u => [u.supportUserId, u.userMedal.userMedalId, u.userMedal.medalId]);
    parentPort.postMessage({ result: users, chosen: data.startStageData?.supportUserId });
  });
}

async function check() {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'quest-support-'));
  const { port1, port2 } = new MessageChannel();
  const workers = [port1, port2].map((support, slot) => new Worker(__filename, {
    workerData: { hostedPlayer: true, support }, transferList: [support], stdout: true, stderr: true,
    env: { ...process.env, KHUX_PARTY_DIR: dir, KHUX_PARTY_SLOT: String(slot),
      KHUX_SAVE: path.join(dir, 'char-' + slot), KHUX_LOG_DIR: path.join(dir, 'logs-' + slot) },
  }));
  try {
    for (const w of workers) { w.stdout.resume(); w.stderr.resume(); }
    const [a, b] = workers.map(w => async (body = {}) => {
      w.postMessage(body);
      for (;;) {
        const [m] = await once(w, 'message');
        if ('result' in m) return m;
      }
    });
    require('./test-fixtures/lobby-party')(dir)('team', 7);
    await Promise.all([a({ share: 2 }), b({ share: 3 })]);
    const alice = [1, 2, 11021], bob = [2, 3, 13031];
    assert.deepEqual((await a()).result, [bob, alice], 'leader must see the guest share');
    assert.deepEqual((await b()).result, [alice, bob], 'guest must see the leader share');
    assert.deepEqual(await a({ borrow: 2 }), { result: [bob], chosen: 2 });
    assert.deepEqual(await b({ borrow: 1 }), { result: [alice], chosen: 1 });
    assert.deepEqual((await b({ borrow: 2 })).result, [bob]);
    await b({ share: 1 });
    assert.deepEqual(await a({ borrow: 2 }), { result: [], chosen: 0 });
    assert.deepEqual((await a()).result[0], [2, 1, 13021]);
    await b({ share: 3, remove: true });
    assert.deepEqual((await a()).result, [alice]);
    await b({ share: 99 });
    assert.deepEqual((await a()).result, [alice]);
    await b({ share: 0 });
    assert.deepEqual((await a()).result, [alice]);
    assert.deepEqual(await a({ borrow: 2 }), { result: [], chosen: 0 });
    fs.unlinkSync(path.join(dir, 'party-approval-1.json'));
    assert.deepEqual((await b()).result, [[2, 1, 13021]]);
    assert.deepEqual(await b({ borrow: 1 }), { result: [], chosen: 0 });
    console.log('PASS stock quest lists, both borrowers, changed or absent shares, leave and self support');
  } finally {
    await Promise.all(workers.map(w => w.terminate()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (workerData?.hostedPlayer) player();
else check().catch(e => { console.error(e); process.exitCode = 1; });
