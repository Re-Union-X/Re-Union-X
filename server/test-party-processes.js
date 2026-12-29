const path = require('node:path'), f = require('node:fs'), A = require('node:assert/strict');
const base = process.argv[2] === 'client' ? process.env.KHUX_PARTY_DIR : f.mkdtempSync(path.join(require('node:os').tmpdir(), 'isolated-pair-'));
if (process.argv[2] !== 'client') {
  require('./test-fixtures/lobby-party')(base)('fixture-party', 4231);
}
function client() {
  const a = require('node:assert/strict'), slot = +process.env.KHUX_PARTY_SLOT;
  console.log = console.warn = () => {};
  const threads = require('node:worker_threads'), Worker = threads.Worker;
  threads.Worker = class extends Worker {
    constructor(filename, opts) {
      a.equal(path.basename(filename), 'photon.js');
      super(require.resolve('./test-fixtures/multiplayer-worker'), opts);
    }
  };
  delete process.env.KHUX_PHOTON_THREAD;
  delete process.env.KHUX_PHOTON;
  const server = require('./server'), t = server._test;
  function call(fn, ...args) {
    let output;
    fn({ writeHead(c) { a.equal(c, 200); }, end(b) { output = b.toString(); } }, ...args);
    return output;
  }
  const multi = (kind, body) => JSON.parse(call(res => server.multi().respond(kind, res, body)));
  call(t.respondUserCreate, { name: slot ? 'Visitor' : 'Leader', unionId: 1 });
  const c = server.multi().current(), event = c.event.eventKey, multiId = c.row.multiId;
  const status = multi('multistatus');
  a.equal(status.multiEvents[0].multiId, multiId);
  a.deepEqual(status.multiUsers.map(u => u.supportUserId), slot ? [1] : [2]);
  const page = call(t.respondMultiWeb, '/web/multi/event/' + encodeURIComponent(event) + '?from=catalog');
  const url = page.match(/\/web\/multi\/lobby\/[a-f0-9-]+\//)?.[0];
  a.ok(url);
  const create = () => multi('multicreate', { multiId });
  const w = server.multi().startPhoton(() => { });
  w.ref();
  a.ok(w instanceof Worker);
  w.on('message', r => { if (r[0] === 'RESULT')
    process.send(r[1]); });
  if (!slot) {
    const cancel = JSON.parse(call(t.respondMultiPost, url + 'ready'));
    a.deepEqual(cancel.ready, [true, false]);
    a.deepEqual(JSON.parse(call(t.respondMultiPost, url + 'cancel')).ready, [false, false]);
  }
  // Exercise different local histories through stock handlers.
  for (let i = 0; i < (slot ? 0 : 4); i++)
    create();
  process.on('message', op => {
    try {
      if (['open', 'send', 'messages', 'disconnect'].includes(op))
        return w.postMessage({ dry: op, multiId });
      if (op === 'start') {
        const r = t.player.multiRoom;
        const response = multi('multistart', { multiId, multiRoomId: r.roomId, multiStageId: r.multiStageId, roomCreateUserId: 1, userKeybladeId: slot + 1, isSteal: 0 });
        return process.send({ blade: response.userKeybladeId });
      }
      if (op === 'create') {
        const r = create(), open = t.player.multiRoom;
        a.ok(r.multiStageId > 0 && r.multiRoomId > 0 && r.timeMissionIds.length > 0);
        a.equal(r.multiStageId, open.multiStageId);
        a.equal(r.multiRoomId, open.roomId);
        a.deepEqual(r.timeMissionIds, open.timeMissionIds);
        a.ok(Array.isArray(r.userEnemyDropItems) && Array.isArray(r.userTreasures));
        process.send({ room: r.multiRoomId, stage: r.multiStageId, missions: r.timeMissionIds,
          drops: r.userEnemyDropItems.length, treasures: r.userTreasures.length });
      }
      else {
        const r = JSON.parse(call(op === 'state' ? t.respondMultiWeb : t.respondMultiPost, url + op));
        process.send({ ready: r.ready, both: r.both });
      }
    }
    catch (e) {
      process.send({ failure: e.name, op });
    }
  });
  process.send({ pid: process.pid, slot, multiId, seq: t.player.multiRoomSeq || 0, worker: w.threadId });
}
if (process.argv[2] === 'client') client();
else main();
function main() {
  const kids = ['0', '1'].map(slot => require('node:child_process').fork(__filename, ['client'], { env: { ...process.env, KHUX_PARTY_DIR: base,
      KHUX_PARTY_SLOT: slot, KHUX_SAVE: path.join(base, 'temporary-player-' + slot + '.json'),
      KHUX_LOG_DIR: path.join(base, 'test-logs-' + slot) }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }));
  function get(i, op) {
    return new Promise((resolve, reject) => {
      const b = kids[i], lost = code => reject(Error('child ' + i + ' ended: ' + code));
      b.once('exit', lost);
      b.once('message', r => {
        b.off('exit', lost);
        if (r.failure)
          reject(Error(r.failure + ' ' + op));
        else
          resolve(r);
      });
      if (op)
        b.send(op);
    });
  }
  const clock = setTimeout(() => { kids.forEach(k => k.kill()); process.exitCode = 1; }, 24000);
  (async () => {
    const [h, g] = await Promise.all([get(0), get(1)]);
    A.notEqual(h.pid, g.pid);
    A.equal(h.multiId, g.multiId);
    A.notEqual(h.seq, g.seq);
    A.deepEqual((await get(0, 'ready')).ready, [true, false]);
    A.ok((await get(1, 'ready')).both);
    A.ok((await get(0, 'state')).both);
    const host = await get(0, 'create'), hm = await get(0, 'open');
    A.deepEqual(hm, { master: 32760, game: [], retry: [] }, 'HTTP launch invisible in live worker');
    const guest = await get(1, 'create'), gm = await get(1, 'open');
    A.equal(guest.room, host.room, 'guest must adopt the ready host room');
    A.equal(guest.stage, host.stage, 'guest must adopt the same stage');
    A.deepEqual(guest.missions, host.missions, 'guest must adopt leader missions');
    A.equal(gm.master, 0);
    A.deepEqual(gm.game[0], { op: 226, rc: 0, actor: 2, members: [1, 2] });
    A.deepEqual(gm.retry, [], 'identical guest retry must not return a rejection or second admission');
    A.deepEqual(await get(1, 'start'), { blade: 2 });
    const admitted = await get(0, 'messages');
    A.deepEqual(admitted[0], { op: 226, rc: 0, actor: 1, members: [1, 2] });
    A.deepEqual(await get(0, 'start'), { blade: 1 });
    for (const i of [0, 1]) {
      await get(i, 'send');
      A.deepEqual(await get(1 - i, 'messages'), [{ event: 3, sender: i + 1, len: 28 }]);
    }
    await get(1, 'disconnect');
    await get(0, 'disconnect');
    console.log('PASS two independent synthetic full servers each with a real default worker, unscoped create, retry of the guest reliable seq3 game join, guest-first start, asymmetric blades and two-way 28-byte motion. Sockets stubbed.');
  })().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { clearTimeout(clock); kids.forEach(k => k.kill()); f.rmSync(base, { recursive: true, force: true }); });
}
