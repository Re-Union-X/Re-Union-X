const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const waiting = require('./party-waiting');
const photon = require('./photon');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-waiting-'));
const env = { directory: dir, slot: '0' };
const host = { generation: 'synthetic-generation', party: { partyId: 1 } };
const prop = Buffer.from([0x68, 0, 0]);
function packet(type, payload = Buffer.alloc(0), seq = 1) {
  const datagram = Buffer.alloc(24 + payload.length);
  datagram[3] = 1;
  datagram[12] = type;
  datagram[13] = 0;
  datagram[14] = 1;
  datagram.writeUInt32BE(12 + payload.length, 16);
  datagram.writeUInt32BE(seq, 20);
  payload.copy(datagram, 24);
  return datagram;
}
function messages(sent, decode = photon.decodeMessage) {
  const out = [], fragments = new Map();
  for (const datagram of sent) {
    let offset = 12;
    for (let n = 0; n < datagram[3]; n++) {
      const size = datagram.readUInt32BE(offset + 4);
      const body = datagram.subarray(offset + 12, offset + size);
      if (datagram[offset] === 6) out.push(decode(body));
      if (datagram[offset] === 7) out.push(decode(body.subarray(4)));
      if (datagram[offset] === 8) {
        const start = body.readUInt32BE(0), count = body.readUInt32BE(4);
        const number = body.readUInt32BE(8), total = body.readUInt32BE(12);
        const at = body.readUInt32BE(16);
        let fragment = fragments.get(start);
        if (!fragment) {
          fragment = { data: Buffer.alloc(total), seen: new Set() };
          fragments.set(start, fragment);
        }
        body.subarray(20).copy(fragment.data, at);
        fragment.seen.add(number);
        if (fragment.seen.size === count) {
          out.push(decode(fragment.data));
          fragments.delete(start);
        }
      }
      offset += size;
    }
  }
  return out;
}
// Build 223 needs a typed integer array for the pair. The server decoder accepts
// both encodings, so inspect parameters 252 and 254 together on the actual wire.
function checkJoinWire(...peers) {
  const paired = peers.length === 2;
  const list = paired ? [0x79, 0, 2, 0x69, 0, 0, 0, 1, 0, 0, 0, 2] : [0x6e, 0, 0, 0, 1, 0, 0, 0, 1];
  const suffix = id => Buffer.from([252, ...list, 254, 0x69, 0, 0, 0, id]).toString('hex');
  const expected = [[['f303e2', suffix(1)], ['f304ff', suffix(1)]]];
  if (paired) {
    expected[0].push(['f304ff', suffix(2)]);
    expected.push([['f303e2', suffix(2)], ['f304ff', suffix(2)]]);
  }
  const wire = b => [b.subarray(0, 3).toString('hex'), b.subarray(b.lastIndexOf(252)).toString('hex')];
  const actual = peers.map(peer => messages(peer.sent, wire));
  assert.deepEqual(actual, expected, 'JoinGame and every Join must carry the actor list followed by the actor number');
}
function fragmentSequences(sent) {
  return sent.flatMap((datagram) => {
    const seqs = [];
    let offset = 12;
    for (let n = 0; n < datagram[3]; n++) {
      if (datagram[offset] === 8) seqs.push(datagram.readUInt32BE(offset + 8));
      offset += datagram.readUInt32BE(offset + 4);
    }
    return seqs;
  });
}
function peerHandler(slot) {
  process.env.KHUX_PARTY_SLOT = slot;
  const sent = [], logs = [];
  const handler = photon.createHandler((...parts) => logs.push(parts.join(' ')), (data) => sent.push(data));
  const rinfo = { address: '127.0.0.1', port: slot === '0' ? 5100 : 5101 };
  handler.onMessage(packet(2, Buffer.alloc(2)), rinfo);
  handler.peers.values().next().value.role = 'game';
  sent.length = 0;
  return { handler, sent, logs, rinfo };
}

// Characterize room actors independently of the gameplay ID. Only the fixture knows this marker.
function checkActorMarker(server, directory) {
  const pair = require('./party-pair-view');
  const readProfile = require('./test-fixtures/party-profile')(server, pair);
  const marked = { marker: 'violet' };
  const leader = { marker: 'amber' };
  const roomProps = { T9fo: 1, uT8e: '337:17104021' };
  function join(slot, props, properties = roomProps) {
    const peer = peerHandler(slot);
    const params = { 255: 'marker-room', 248: properties, 249: props };
    peer.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]), photon.wParams(params)]), 2), peer.rinfo);
    return peer;
  }
  function replies(peer) {
    return messages(peer.sent).filter(m => m.kind === 'RESPONSE' && m.op === 226);
  }
  function checkReply(peer, actor, rows) {
    const responses = replies(peer);
    assert.equal(responses.length, 1);
    const [{ rc, params }] = responses;
    assert.equal(rc, 0);
    assert.equal(params[254], actor);
    assert.deepEqual(params[252], Object.keys(rows).map(Number));
    assert.deepEqual(params[248], { ...roomProps, 248: 1, 252: params[252].length, 253: true, 254: true });
    assert.deepEqual(params[249], rows);
  }
  function checkGuest(partyId) {
    assert.equal(pair.localUserId(), 2);
    if (readProfile) {
      const profile = readProfile();
      assert.equal(profile.userData.user.userId, 2);
      assert.equal(profile.party.partyId, partyId);
    }
  }

  process.env.KHUX_PARTY_DIR = directory;
  const solo = join('1', marked);
  checkJoinWire(solo);
  checkGuest(0);
  checkReply(solo, 1, { 1: marked });
  const generation = 'marker-generation';
  fs.writeFileSync(path.join(directory, 'party-0.json'), JSON.stringify({
    generation, party: { partyId: 1 }, partyLeader: { userName: 'Host', supportUserId: 1 } }));
  fs.writeFileSync(path.join(directory, 'party-request-1.json'), JSON.stringify({
    generation, hostSlot: '0', user: { userName: 'Guest', supportUserId: 2 } }));
  fs.writeFileSync(path.join(directory, 'party-approval-1.json'), JSON.stringify({ generation, hostSlot: '0' }));
  const panel = { T9fo: 1, ubct: true }, immediate = { T9fo: 0, ubct: false };
  delete process.env.KHUX_PARTY_DIR;
  assert.equal(replies(join('0', leader, panel))[0].rc, 0);
  process.env.KHUX_PARTY_DIR = directory;
  const slots = [['0', leader], ['1', marked]];
  for (const [slot, props] of slots) {
    const peer = join(slot, props, immediate);
    assert.equal(replies(peer)[0].rc, 0);
    assert.deepEqual(replies(peer)[0].params[252], [1]);
    assert.equal(messages(peer.sent).filter(m => m.kind === 'EVENT' && m.code === 255).length, 1);
  }
  const stopped = slots.map(([slot, props]) => join(slot, props, panel));
  assert.deepEqual(stopped.map(peer => replies(peer).map(m => m.rc)), [[32764], [32764]]);
  for (const peer of stopped) {
    assert.equal(messages(peer.sent).length, 1);
    assert.match(replies(peer)[0].dbg, /Details.*Begin Now/);
    const game = peer.handler.peers.values().next().value;
    assert.ok(!game.room && !game.pendingParty && !game.partyOwner);
  }
  assert.equal(fs.readdirSync(directory).some(name => name.startsWith('party-room-')), false);
  const host = join('0', leader);
  assert.equal(replies(host).length, 0, 'the new host inherited a guest');
  const guest = join('1', marked);
  checkGuest(1);
  process.env.KHUX_PARTY_SLOT = '0';
  host.handler.onMessage(packet(5, Buffer.alloc(0), 3), host.rinfo);
  const rows = { 1: leader, 2: marked };
  checkJoinWire(host, guest);
  checkReply(host, 1, rows);
  checkReply(guest, 2, rows);
  // One more handler tick must not redeliver a reply or update the old solo peer.
  for (const [slot, peer] of [['0', host], ['1', guest], ['1', solo]]) {
    process.env.KHUX_PARTY_SLOT = slot;
    peer.handler.onMessage(packet(5, Buffer.alloc(0), 4), peer.rinfo);
    assert.equal(replies(peer).length, 1);
  }
  console.log('PASS actor marker: gameplay ID 2, solo actor 1, paired actor 2, one reply per peer',
    readProfile ? '(profile checked)' : '(slot mapping only)');
}

try {
  fs.writeFileSync(path.join(dir, 'party-0.json'), JSON.stringify(host));
  fs.writeFileSync(path.join(dir, 'party-approval-1.json'), JSON.stringify({
    generation: host.generation, hostSlot: '0' }));
  fs.writeFileSync(path.join(dir, 'party-request-1.json'), JSON.stringify({
    generation: host.generation, hostSlot: '0' }));
  assert.equal(waiting.publishHost({ ...env, slot: '2' }, { room: 'none', playerProps: prop }), null);
  assert.equal(waiting.matchGuest({ ...env, slot: '0' }, '337:17104021'), null);
  assert.equal(waiting.matchGuest({ ...env, slot: '1' }, 'event-a'), null);
  const roomInfo = { room: 'real-room', event: '337:17104021', roomProps: prop, playerProps: prop };
  const first = waiting.publishHost(env, roomInfo);
  assert.equal(waiting.matchGuest({ ...env, slot: '1' }, 'event-b'), null);
  const match = waiting.matchGuest({ ...env, slot: '1' }, '340:17104021');
  assert.equal(match.room, 'real-room');
  assert.deepEqual(match.roomProps, prop);
  waiting.publishGuest({ ...env, slot: '1' }, match, prop);
  assert.equal(waiting.publishGuest({ ...env, slot: '1' }, { ...match, generation: 'wrong' }, prop), false);
  assert.equal(waiting.readGuest(env, 'wrong'), null);
  assert.deepEqual(waiting.readGuest(env, first)?.playerProps, prop);
  // A repeated room name does not transfer ownership, even with the same Party and event.
  const second = waiting.publishHost(env, roomInfo);
  assert.equal(waiting.readGuest(env, second), null, 'a new room inherited the prior guest');
  assert.notEqual(first, second);
  assert.equal(waiting.currentHost(env, first, roomInfo.room), false);
  const guestEnv = { ...env, slot: '1' };
  const next = waiting.matchGuest(guestEnv, roomInfo.event);
  const replaced = waiting.publishGuest(guestEnv, next, Buffer.from('previous'));
  assert.ok(waiting.publishGuest(guestEnv, next, Buffer.from('current')));
  waiting.clear(guestEnv, replaced);
  assert.equal(waiting.publishGuest(guestEnv, match, prop), false);
  assert.equal(waiting.readGuest(env, first), null);
  assert.equal(waiting.readGuest(env, second).playerProps.toString(), 'current');
  const requestFile = path.join(dir, 'party-request-1.json');
  const request = JSON.parse(fs.readFileSync(requestFile));
  fs.writeFileSync(requestFile, JSON.stringify({ ...request, user: { partyApplicantId: 42 } }));
  assert.equal(waiting.matchGuest(guestEnv, roomInfo.event), null);
  assert.equal(waiting.readGuest(env, second), null);
  fs.writeFileSync(requestFile, JSON.stringify({ ...request, hostSlot: '1' }));
  assert.equal(waiting.publishHost(env, roomInfo), null);
  fs.writeFileSync(requestFile, JSON.stringify(request));
  process.env.KHUX_PARTY_DIR = dir;
  process.env.KHUX_PARTY_SLOT = '0';
  const hostPeer = {};
  const hostJoin = photon.RESPONDERS.game226(hostPeer, { 255: 'real-room',
    248: { T9fo: 1, uT8e: '337:17104021' } }, { 248: prop, 249: prop });
  assert.ok(waiting.currentHost(env, hostJoin.defer, 'real-room'));
  process.env.KHUX_PARTY_SLOT = '1';
  assert.equal(photon.RESPONDERS[225]({}, { 248: { T9fo: 1, uT8e: '340:17104021' } }).rc, 0);
  const guestJoin = photon.RESPONDERS.game226({}, { 255: 'real-room' }, { 249: prop });
  assert.equal(guestJoin.raw[252].readUInt16BE(1), 2);
  assert.equal(guestJoin.raw[249].readUInt16BE(1), 2);
  assert.ok(guestJoin.raw[248].includes(Buffer.from([0x62, 252, 0x62, 2])));
  fs.unlinkSync(path.join(dir, 'party-room-guest-1.json'));
  const hostHandler = peerHandler('0');
  const room = { 255: 'real-room', 248: { T9fo: 1, uT8e: '337:17104021' },
    249: { owner: 'real-host' } };
  hostHandler.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]), photon.wParams(room)]), 2), hostHandler.rinfo);
  assert.equal(messages(hostHandler.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 0,
    JSON.stringify(messages(hostHandler.sent)) + '\n' + hostHandler.logs.join('\n'));
  const guestHandler = peerHandler('1');
  guestHandler.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]),
    photon.wParams({ ...room, 248: { T9fo: 1, uT8e: '340:17104021' },
      249: { owner: 'real-guest' } })]), 2), guestHandler.rinfo);
  const guestMessages = messages(guestHandler.sent);
  const guestReply = guestMessages.find((m) => m.kind === 'RESPONSE' && m.op === 226);
  assert.equal(guestReply.params[254], 2);
  assert.equal(guestReply.params[249][1].owner, 'real-host');
  assert.equal(guestReply.params[249][2].owner, 'real-guest');
  assert.deepEqual(guestReply.params[252], [1, 2]);
  process.env.KHUX_PARTY_SLOT = '0';
  hostHandler.handler.onMessage(packet(5, Buffer.alloc(0), 3), hostHandler.rinfo);
  const delivered = messages(hostHandler.sent);
  const response = delivered.filter((m) => m.kind === 'RESPONSE' && m.op === 226);
  assert.equal(response.length, 1);
  assert.equal(response[0].params[254], 1);
  assert.deepEqual(response[0].params[252], [1, 2]);
  assert.deepEqual(Object.keys(response[0].params[249]), ['1', '2']);
  assert.equal(response[0].params[249][1].owner, 'real-host');
  assert.equal(response[0].params[249][2].owner, 'real-guest');
  assert.deepEqual(delivered.filter((m) => m.kind === 'EVENT' && m.code === 255).map((m) => m.params[254]), [1, 2]);
  assert.ok(hostHandler.logs.some((line) => /deferred.*226.*actors 2.*events 2/.test(line)));
  hostHandler.handler.onMessage(packet(5, Buffer.alloc(0), 4), hostHandler.rinfo);
  assert.equal(messages(hostHandler.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 1);
  assert.equal(hostHandler.logs.filter((line) => /deferred.*226.*actors 2.*events 2/.test(line)).length, 1);
  fs.unlinkSync(path.join(dir, 'party-room-guest-1.json'));
  const bigHost = peerHandler('0');
  const bigRoom = { ...room, 248: { ...room[248], padding: 'x'.repeat(1800) } };
  bigHost.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]),
    photon.wParams(bigRoom)]), 5), bigHost.rinfo);
  assert.equal(messages(bigHost.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 0);
  const bigGuest = peerHandler('1');
  bigGuest.handler.onMessage(packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]),
    photon.wParams({ ...room, 248: { T9fo: 1, uT8e: '340:17104021' },
      249: { owner: 'real-guest' } })]), 5), bigGuest.rinfo);
  const guestSeqs = fragmentSequences(bigGuest.sent);
  assert.ok(guestSeqs.length > 1);
  for (const [i, seq] of guestSeqs.entries()) {
    const ack = Buffer.alloc(8);
    ack.writeUInt32BE(seq, 0);
    bigGuest.handler.onMessage(packet(1, ack, 8 + i), bigGuest.rinfo);
  }
  assert.ok(bigGuest.logs.some((line) => line.includes(`paired op 226 fragment ACK ${guestSeqs.length}/${guestSeqs.length}`)));
  assert.ok(fs.existsSync(path.join(dir, 'party-room-guest-1.json')));
  process.env.KHUX_PARTY_SLOT = '0';
  bigHost.handler.onMessage(packet(5, Buffer.alloc(0), 6), bigHost.rinfo);
  assert.ok(bigHost.sent.some((datagram) => datagram.includes(Buffer.from([8, 0, 1, 4]))));
  const bigReply = messages(bigHost.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226);
  assert.equal(bigReply.length, 1);
  assert.deepEqual(bigReply[0].params[252], [1, 2]);
  assert.equal(bigReply[0].params[248].padding.length, 1800);
  assert.equal(bigReply[0].params[248][252], 2);
  assert.deepEqual(Object.keys(bigReply[0].params[249]), ['1', '2']);
  assert.equal(bigReply[0].params[249][1].owner, 'real-host');
  assert.equal(bigReply[0].params[249][2].owner, 'real-guest');
  assert.deepEqual(messages(bigHost.sent).filter((m) => m.kind === 'EVENT' && m.code === 255)
    .map((m) => m.params[254]), [1, 2]);
  const fragmentSeqs = fragmentSequences(bigHost.sent);
  assert.ok(fragmentSeqs.length > 1);
  for (const [i, seq] of fragmentSeqs.entries()) {
    const ack = Buffer.alloc(8);
    ack.writeUInt32BE(seq, 0);
    bigHost.handler.onMessage(packet(1, ack, 8 + i), bigHost.rinfo);
  }
  assert.ok(bigHost.logs.some((line) => line.includes(`paired op 226 fragment ACK ${fragmentSeqs.length}/${fragmentSeqs.length}`)));
  bigHost.handler.onMessage(packet(5, Buffer.alloc(0), 7), bigHost.rinfo);
  assert.equal(messages(bigHost.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 1);
  delete process.env.KHUX_PARTY_DIR;
  delete process.env.KHUX_PARTY_SLOT;
  fs.writeFileSync(path.join(dir, 'party-approval-1.json'), JSON.stringify({
    generation: 'stale', hostSlot: '0' }));
  assert.equal(waiting.matchGuest({ ...env, slot: '1' }, '340:17104021'), null);
  assert.equal(waiting.readGuest(env, host.generation), null);
  fs.writeFileSync(path.join(dir, 'party-approval-1.json'), JSON.stringify({
    generation: host.generation, hostSlot: '0' }));
  const roomFile = path.join(dir, 'party-room-0.json');
  const old = JSON.parse(fs.readFileSync(roomFile));
  fs.writeFileSync(roomFile, JSON.stringify({ ...old, at: Date.now() - 16000 }));
  assert.equal(waiting.matchGuest({ ...env, slot: '1' }, '340:17104021'), null);
  waiting.clear(env, old.session);
  assert.equal(fs.existsSync(roomFile), false);
  checkActorMarker(require.resolve('./server'), fs.mkdtempSync(path.join(dir, 'marker-')));
  delete process.env.KHUX_PARTY_DIR;
  delete process.env.KHUX_PARTY_SLOT;
  console.log('PASS party waiting');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

async function timerDelivery() {
  const timerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-timer-'));
  process.env.KHUX_PARTY_DIR = timerDir;
  try {
    const generation = 'timer-generation';
    fs.writeFileSync(path.join(timerDir, 'party-0.json'), JSON.stringify({ generation, party: { partyId: 1 } }));
    for (const name of ['party-approval-1.json', 'party-request-1.json'])
      fs.writeFileSync(path.join(timerDir, name), JSON.stringify({ generation, hostSlot: '0' }));
    const join = (room, properties) => packet(6, Buffer.concat([Buffer.from([0xf3, 2, 226]),
      photon.wParams({ 255: room, 248: properties, 249: { owner: properties.owner } })]), 2);
    const host = peerHandler('0');
    host.handler.onMessage(join('timer-room', { T9fo: 1, uT8e: '337:17104021', owner: 'host' }), host.rinfo);
    assert.equal(messages(host.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 0);
    const guest = peerHandler('1');
    guest.handler.onMessage(join('timer-room', { T9fo: 1, uT8e: '340:17104021', owner: 'guest' }), guest.rinfo);
    process.env.KHUX_PARTY_SLOT = '0';
    await new Promise((resolve) => setTimeout(resolve, 200));
    const delivered = messages(host.sent);
    const response = delivered.filter((m) => m.kind === 'RESPONSE' && m.op === 226);
    assert.equal(response.length, 1);
    assert.deepEqual(response[0].params[252], [1, 2]);
    assert.equal(response[0].params[249][1].owner, 'host');
    assert.equal(response[0].params[249][2].owner, 'guest');
    assert.deepEqual(delivered.filter((m) => m.kind === 'EVENT' && m.code === 255)
      .map((m) => m.params[254]), [1, 2]);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(messages(host.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 1);
    let previousGuest = guest;
    for (const name of ['new-room', 'old-room']) {
      const oldRoom = peerHandler('0');
      oldRoom.handler.onMessage(join('old-room', { T9fo: 1, uT8e: '337:17104021', owner: 'old' }), oldRoom.rinfo);
      oldRoom.handler.peers.values().next().value.pendingParty.at = Date.now() - 10001;
      const newRoom = peerHandler('0');
      newRoom.handler.onMessage(join(name, { T9fo: 1, uT8e: '337:17104021', owner: 'new' }), newRoom.rinfo);
      oldRoom.handler.onMessage(packet(4, Buffer.alloc(0), 3), oldRoom.rinfo);
      assert.equal(JSON.parse(fs.readFileSync(path.join(timerDir, 'party-room-0.json'))).room, name);
      const newGuest = peerHandler('1');
      newGuest.handler.onMessage(join(name, { T9fo: 1, uT8e: '340:17104021', owner: name }), newGuest.rinfo);
      previousGuest.handler.onMessage(packet(4, Buffer.alloc(0), 3), previousGuest.rinfo);
      previousGuest = newGuest;
      process.env.KHUX_PARTY_SLOT = '0';
      await new Promise((resolve) => setTimeout(resolve, 40));
      assert.equal(messages(oldRoom.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 0);
      const replies = messages(newRoom.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226);
      assert.equal(replies.length, 1);
      assert.equal(replies[0].params[249][2].owner, name);
      assert.equal(JSON.parse(fs.readFileSync(path.join(timerDir, 'party-room-0.json'))).room, name);
    }
    fs.unlinkSync(path.join(timerDir, 'party-room-guest-1.json'));
    const stale = peerHandler('0');
    stale.handler.onMessage(join('unused-room', { T9fo: 1, uT8e: '337:17104021', owner: 'host' }), stale.rinfo);
    stale.handler.onMessage(packet(4, Buffer.alloc(0), 3), stale.rinfo);
    waiting.publishHost({ directory: timerDir, slot: '0' },
      { room: 'unused-room', event: '337:17104021', roomProps: prop, playerProps: prop });
    const late = waiting.matchGuest({ directory: timerDir, slot: '1' }, '340:17104021');
    assert.ok(late);
    waiting.publishGuest({ directory: timerDir, slot: '1' }, late, prop);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(messages(stale.sent).filter((m) => m.kind === 'RESPONSE' && m.op === 226).length, 0);
    console.log('PASS party timer delivery');
  } finally {
    delete process.env.KHUX_PARTY_DIR;
    delete process.env.KHUX_PARTY_SLOT;
    fs.rmSync(timerDir, { recursive: true, force: true });
  }
}
timerDelivery().then(() => require('./test-party-retry')({ peerHandler, packet, messages, photon }))
  .then(() => require('./test-native-match')({ peerHandler, packet, messages, photon, checkJoinWire }))
  .then(() => require('./test-party-ticks')({ peerHandler, packet, photon }))
  .catch((error) => { console.error(error); process.exitCode = 1; });
