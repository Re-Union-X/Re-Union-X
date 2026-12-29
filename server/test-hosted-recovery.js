'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const pair = require('./test-fixtures/hosted-pair'), web = require('./test-fixtures/hosted-web'), peer = require('./test-fixtures/hosted-peer');
if (process.argv.length === 2) {
  for (const seat of ['0', '1']) {
    for (const exit of ['loss', 'retire']) {
      console.log('Departed seat', seat, exit);
      execFileSync(process.execPath, [__filename, seat, exit], { stdio: 'inherit', timeout: 25000 });
    }
  }
  process.exit(0);
}
const game = { ubct: false, Kf2K: false, uT8e: '12:4:7' };
const seats = [0, 1];
const departed = Number(process.argv[2]), other = 1 - departed;
const clean = process.argv[3] === 'retire';
let phase = 'setup';
const timer = setTimeout(() => { console.error('timeout', phase); process.exit(1); }, 15000);
pair(async ({ h, g, profiles, handlers, log, state }) => {
  const endpoints = [h, g], api = endpoints.map(web);
  const saved = i => JSON.parse(fs.readFileSync(profiles[i]));
  const details = async (i) => {
    const page = await api[i].call('/web/multi');
    return api[i].call(page.match(/\/web\/multi\/lobby\/[a-z0-9-]+\//)[0] + 'state');
  };
  phase = 'prep';
  const empty = [false, false];
  const pending = seats.map(i => i === departed);
  const paired = [true, true];
  const checkReady = async (expected) => {
    for (const i of seats) {
      const current = await details(i);
      assert.equal(current.slot, i);
      assert.deepEqual(current.ready, expected);
      assert.equal(current.both, expected.every(Boolean));
    }
  };
  await checkReady(empty);
  assert.deepEqual((await api[departed].ready()).ready, pending);
  api[departed] = web(endpoints[departed]);
  const prep = await details(departed);
  assert.equal(prep.slot, departed);
  assert.equal(prep.both, false);
  assert.equal(prep.ready[departed], true);
  assert.equal((await api[other].ready()).both, true);
  const party = path.join(state, 'party');
  const presence = () => ({
    host: fs.existsSync(path.join(party, 'party-room-0.json')),
    guest: fs.existsSync(path.join(party, 'party-room-guest-1.json')),
    live: fs.readdirSync(party, { withFileTypes: true }).filter(row => row.isDirectory() && row.name.startsWith('party-live-')).length
  });
  function pairedLaunch(offset, selected) {
    const lines = log.slice(offset).filter(line => line.startsWith('[party-pair]'));
    assert.equal(lines.length, 2);
    const rows = lines.map(line => {
      const fields = line.match(/^\[party-pair\] actor=([12]) room=(\d+) launch=([a-f0-9]{16}) session=([a-f0-9]{16})$/);
      assert(fields);
      const [, actor, room, launch, session] = fields;
      assert.equal(Number(room), selected.multiRoomId);
      return { actor, launch, session };
    });
    assert.deepEqual(rows.map(row => row.actor).sort(), ['1', '2']);
    assert(rows[0].launch === rows[1].launch);
    assert(rows[0].session === rows[1].session);
    return rows[0];
  }
  async function observeRetirement() {
    const start = performance.now();
    const initial = presence();
    let last = initial;
    // Sample over several stock heartbeat periods. The window only bounds observation.
    while ((last.host || last.guest || last.live) && performance.now() - start < 3000) {
      await new Promise(resolve => setTimeout(resolve, 25));
      last = presence();
    }
    const status = row => [Number(row.host), Number(row.guest), row.live].join(',');
    console.log('Room occupancy before and after cleanup', status(initial), status(last));
  }
  let previous, firstLaunch;
  for (let round = 0; round < 2; round++) {
    await checkReady(paired);
    const offset = log.length;
    const peers = [];
    try {
      for (const i of seats) {
        phase = 'create ' + round + ' ' + i;
        const selected = await api[i].create();
        const room = { multiId: 7, multiRoomId: selected.multiRoomId, multiStageId: selected.multiStageId };
        if (!i) {
          if (previous)
            assert.notEqual(room.multiRoomId, previous.multiRoomId);
          previous = room;
        }
        assert.deepEqual(room, previous);
        assert.equal(selected.userTreasures[0].i, i);
        const master = await peer(endpoints[i], handlers[0], 'master');
        try {
          master.issue(6, 225, { 248: game });
          assert.equal((await master.take(m => m.op === 225)).rc, i ? 0 : 32760);
        }
        finally {
          master.close();
        }
        const p = await peer(endpoints[i], handlers[0], 'game');
        peers[i] = p;
        p.issue(6, 226, { 255: 'spring', 249: { actor: i + 1 }, ...(i ? {} : { 248: { ...game, T9fo: 0 } }) });
      }
      for (const i of seats) {
        phase = 'join ' + round + ' ' + i;
        const join = await peers[i].take(m => m.op === 226);
        assert.equal(join.params[254], i + 1);
        assert.deepEqual(join.params[252], [1, 2]);
      }
      for (const i of [departed, other]) {
        phase = 'start ' + round + ' ' + i;
        const result = await api[i].call('/multi/start', { ...previous, userKeybladeId: 10 + i });
        assert.equal(result.userData.userPoint.count, 90 + i);
        assert.equal(saved(i).multiRoom.roomId, previous.multiRoomId);
      }
      phase = 'pairing ' + round;
      const current = pairedLaunch(offset, previous);
      if (firstLaunch) {
        assert(current.launch !== firstLaunch.launch);
        assert(current.session !== firstLaunch.session);
      }
      firstLaunch = current;
      assert.deepEqual(presence(), { host: true, guest: true, live: 1 });
      await checkReady(empty);
      if (round || clean)
        await api[departed].call('/multi/retire', previous);
      peers[departed].close();
      peers[departed] = null;
      phase = 'survivor ' + round;
      assert.equal((await details(other)).slot, other);
      await api[other].call('/multi/retire', previous);
      if (!round && !clean)
        await observeRetirement();
      for (const i of seats) {
        assert.equal(saved(i).points, 90 + i);
        assert.equal(saved(i).multiRoom.cleared, false);
      }
      await checkReady(empty);
      if (round || clean) {
        for (const row of ['party-room-0.json', 'party-room-guest-1.json']) {
          assert.equal(fs.existsSync(path.join(state, 'party', row)), false);
        }
      }
    }
    finally {
      for (const p of peers)
        p?.close();
    }
    if (!round) {
      api[departed] = web(endpoints[departed]);
      for (const i of [other, departed]) {
        const state = await details(i);
        assert.equal(state.slot, i);
        assert.equal(state.party, prep.party);
        const renewed = await api[i].ready();
        assert.deepEqual(renewed.ready, i === other ? seats.map(seat => seat === other) : paired);
      }
      assert.equal((await details(other)).both, true);
    }
  }
  console.log('PASS paired launches');
}).catch(error => { console.error('FAIL', phase, error); process.exitCode = 1; }).finally(() => clearTimeout(timer));
