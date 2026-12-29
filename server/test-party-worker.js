'use strict';
const assert = require('node:assert/strict'), { once } = require('node:events');
const source = require('node:fs').readFileSync(require.resolve('./photon'), 'utf8');
// Exercise the patched launcher with a socket-free worker entry and fail on fallback.
const launcher = source.slice(source.indexOf('function startPhoton('), source.indexOf('function startSocket('));
const startWorker = new Function('__filename', 'require', 'startSocket', 'partyLaunch', launcher + 'return startPhoton;')(
  require.resolve('./test-fixtures/game-worker'), require, () => assert.fail('unexpected fallback'), require('./party-launch'));
const fixture = require('./test-fixtures/native-party')();
const workers = [];
function worker(index) {
  fixture.slot(index);
  const w = startWorker(0, () => {});
  workers.push(w);
  w.ref();
  return async command => {
    const pending = once(w, 'message');
    w.postMessage(command);
    return (await pending)[0][0];
  };
}

// Give the two Details contexts different wall times without changing the OS.
async function sample() {
  const { AsyncLocalStorage } = require('node:async_hooks'), slots = new AsyncLocalStorage();
  const { mock } = require('node:test'), web = require('./party-lobby-web');
  const multi = () => ({ current: () => ({ event: { eventKey: 'spring' }, row: { multiId: 7 } }) });
  const io = require('node:fs/promises'), rename = io.rename, now = Date.now;
  let requests = 0;
  const clock = mock.method(Date, 'now', () => now() + (slots.getStore() === 0 ? 158 : 0));
  const write = mock.method(io, 'rename', async (src, dest) => {
    await rename(src, dest);
    if (dest.endsWith('party-clock-1.json')) requests++;
  });
  try {
    for (const i of [0, 1]) slots.run(i, () => {
      fixture.slot(i);
      const page = web.detail(multi, 'spring', '<body></body>');
      const path = page.match(/\/web\/multi\/lobby\/[a-z0-9-]+\//)[0];
      const res = { writeHead(code) { assert.equal(code, 200); },
        end(data) { assert.equal(JSON.parse(data).both, true); } };
      web.respond(res, multi, path + 'state', false);
    });
    for (let i = 0; i < 200 && requests < 3; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(requests >= 3, 'complete two timing exchanges before creating the room');
  } finally {
    write.mock.restore();
    clock.mock.restore();
  }
}

async function check() {
  const { ready, create, call } = fixture;
  const h = worker(0), g = worker(1);
  const start = (i, room) => call(i, 'start', { multiStageId: 42, multiRoomId: room }).status;
  async function host(prepare) {
    ready();
    if (prepare) await prepare();
    const room = create(0).body.multiRoomId;
    assert.equal(await h('find'), 32760);
    assert.deepEqual(await h('join'), [], 'the game worker must see the HTTP reservation');
    return room;
  }
  const first = await host();
  assert.equal(start(0, first), 409);
  assert.equal(fixture.players[0].multiRoom.partyActor, 0, 'unstarted pair');
  assert.equal(create(1).body.multiRoomId, first);
  assert.equal(await g('find'), 0);
  assert.deepEqual(await g('join'), [[0, 2]]);
  assert.deepEqual(await g('repeat'), [], 'a reliable retry must not close the admitted guest');
  assert.equal(start(1, first), 200, 'guest admission crosses to HTTP');
  assert.deepEqual(await h('poll'), [[0, 1]]);
  assert.equal(start(0, first), 200, 'host admission crosses to HTTP');
  assert.deepEqual(fixture.players.map(p => p.multiRoom.partyActor), [1, 2]);
  for (const [actor, client] of [[1, h], [2, g]]) {
    const samples = await client('clock');
    assert.equal(samples.length, 1, 'report one clock sample when each party worker opens');
    const [{ line, sent }] = samples;
    assert.equal(line.split(' uptimeMs=')[0], `[party-clock] actor=${actor} room=${first} base=ticket`);
    assert.match(line, / uptimeMs=\d+ sentMs=\d+$/);
    assert.equal(Number(line.split(' sentMs=')[1]), sent);
  }
  console.log('PASS party worker clock uses the shared ticket and records the outgoing timestamp');
  async function event(client) {
    for (let i = 0; i < 200; i++) {
      const m = await client('event');
      if (m) return m;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('no movement from the other worker');
  }
  const barrier = await g('barrier');
  await h({ type: 7, channel: 0, seq: 41, tag: 'first' });
  const firstMove = await event(g);
  console.log('Movement [type, channel, flags, barrier, sequence, actor]', firstMove.slice(0, 6));
  assert.deepEqual(firstMove, [7, 0, 0, barrier, 1, 1, 'first'], 'keep unreliable movement on its source channel');
  await h({ type: 7, channel: 2, seq: 19, tag: 'other' });
  await h({ type: 6, channel: 0, tag: 'reliable' });
  await h({ type: 7, channel: 0, seq: 42, tag: 'last' });
  assert.deepEqual(await event(g), [7, 2, 0, 0, 1, 1, 'other']);
  assert.deepEqual(await event(g), [6, 0, 1, barrier + 1, null, 1, 'reliable']);
  assert.deepEqual(await event(g), [7, 0, 0, barrier + 1, 2, 1, 'last']);
  const home = await h('barrier');
  await g({ type: 7, channel: 0, seq: 88, tag: 'return' });
  assert.deepEqual(await event(h), [7, 0, 0, home, 1, 2, 'return']);
  console.log('PASS movement delivery mode, actor, channel, ordering and independent sequence numbers');
  await h({ type: 7, channel: 0, seq: 43, tag: 'both', group: 1 });
  assert.deepEqual(await event(h), [7, 0, 0, home, 2, 1, 'both']);
  assert.deepEqual(await event(g), [7, 0, 0, barrier + 1, 3, 1, 'both']);
  await h({ type: 7, channel: 2, seq: 20, tag: 'x'.repeat(1010) });
  assert.deepEqual(await event(g), [8, 0, 1, barrier + 2]);
  assert.deepEqual(await event(g), [8, 0, 1, barrier + 3]);
  const receipt = (type, channel, barrier, seq) =>
    `[party-channel] type=${type} channel=${channel} barrier=${barrier} seq=${seq}`;
  assert.deepEqual(await g('channels'), [receipt(7, 0, barrier, 1), receipt(7, 2, 0, 1),
    receipt(6, 0, 'none', barrier + 1), receipt(7, 0, barrier + 1, 2), receipt(7, 0, barrier + 1, 3),
    receipt(8, 0, 'none', barrier + 2), receipt(8, 0, 'none', barrier + 3)], 'log only outgoing motion headers');
  assert.deepEqual(await h('channels'), [receipt(7, 0, home, 1), receipt(7, 0, home, 2)]);
  console.log('PASS outgoing motion header receipts for both workers and local echo');
  const reports = await h('metadata');
  const inputs = reports.filter(line => line.startsWith('[party-input]'));
  assert.deepEqual(inputs, [[0, 41], [2, 19], [0, 42], [0, 43], [2, 20]].map(([ch, seq]) =>
    `[party-input] actor=1 room=${first} channel=${ch} seq=${seq}`), 'report the incoming unreliable transport sequence');
  assert.equal(reports[0], `[party-time] actor=1 room=${first} count=0 processMs=none`);
  assert.equal(reports[1], `[party-sync] actor=1 room=${first} adjustMs=0 radiusMs=none reason=host`);
  assert.equal((await g('metadata'))[1], `[party-sync] actor=2 room=${first} adjustMs=0 radiusMs=none reason=no-sample`);
  await h('time');
  assert.match((await h('metadata')).at(-1), /^\[party-time\] actor=1 room=7 count=1 processMs=\d+$/);
  console.log('PASS paired input sequence and time requests use header metadata only');
  const key = require.resolve('./party-launch'), old = require.cache[key];
  delete require.cache[key];
  const restarted = require(key);
  require.cache[key] = old;
  const savedRoom = fixture.players[0].multiRoom;
  assert.equal(restarted.start({ multiId: 7, multiRoomId: first, multiStageId: 42 }, savedRoom), false,
    'a restarted HTTP context must not resume the previous admission as solo');
  await g('disconnect');
  assert.equal(start(0, first), 409);
  assert.equal(start(1, first), 409);
  await h('disconnect');
  const outdated = await host(sample);
  assert.equal(create(1).status, 200);
  assert.equal(await g('find'), 0);
  assert.deepEqual(await g('join'), [[0, 2]]);
  assert.deepEqual(await h('poll'), [[0, 1]]);
  const line = (await g('metadata')).find(value => value.startsWith('[party-sync]'));
  const timing = line.match(/actor=2 room=\d+ adjustMs=(-?\d+) radiusMs=(\d+) reason=sample$/);
  assert.ok(timing, 'the guest worker must receive the paired clock estimate');
  assert.ok(Math.abs(Number(timing[1]) - 158) <= Number(timing[2]) + 1);
  console.log('PASS worker receives the observed clock offset from the two Details contexts');
  const second = await host();
  assert.equal(start(0, outdated), 409);
  assert.equal(start(0, second), 409, 'an old queued admission cannot accept the new room');
  await g('disconnect');
  assert.deepEqual(await h('timeout'), [[32764, undefined]]);
  assert.equal(start(0, second), 409);
  assert.equal(await h('find'), 32764);
  const solo = create(0);
  assert.equal(solo.status, 200);
  assert.equal(await h('find'), 32760);
  assert.deepEqual(await h('join'), [[0, 1]]);
  assert.deepEqual(await h('clock'), [], 'solo has no party clock sample');
  await h('time');
  assert.deepEqual(await h('metadata'), [], 'solo retains its existing logging');
  assert.equal(start(0, solo.body.multiRoomId), 200);
  assert.equal(restarted.start({ multiRoomId: solo.body.multiRoomId }, fixture.players[0].multiRoom), true);
  await h('disconnect');
  const last = await host();
  await workers[0].terminate();
  assert.equal(require('node:fs').existsSync(require('node:path').join(fixture.directory, 'party-room-0.json')),
    false, 'the exited worker left a host room for a late guest');
  assert.equal(start(0, last), 409);
  const replacement = worker(0);
  assert.notEqual(await replacement('find'), 0);
  assert.equal(start(0, last), 409, 'a new worker cannot inherit an old admission');
  console.log('PASS real worker reservation, admission, timeout, solo and restart');
}
check().finally(async () => {
  await Promise.all(workers.map(w => w.terminate()));
  fixture.close();
}).catch(e => { console.error(e); process.exitCode = 1; });
