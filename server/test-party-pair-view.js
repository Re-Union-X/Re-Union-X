const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pair = require('./party-pair-view');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-pair-view-'));

function checkProfiles(server, partyId) {
  const readProfile = require('./test-fixtures/party-profile')(server, pair);
  const { KHUX_PARTY_DIR, KHUX_PARTY_SLOT } = process.env;
  const saved = { KHUX_PARTY_DIR, KHUX_PARTY_SLOT };
  try {
    const ids = ['0', '1', 'invalid'].map(slot => {
      process.env.KHUX_PARTY_DIR = dir;
      process.env.KHUX_PARTY_SLOT = slot;
      const body = readProfile();
      const { userId, nativeUserId } = body.userData.user;
      assert.equal(body.party.partyId, slot === 'invalid' ? 0 : partyId);
      return { userId, nativeUserId };
    });
    assert.deepEqual(ids.map(u => u.userId), [1, 2, 1]);
    // Observe the separate upstream field. It is not the Party's player key.
    console.log('Profile fields (slot 0, slot 1):', ids.slice(0, 2));
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}
try {
  checkProfiles(require.resolve('./server'), 0);
  const oldDirectory = process.env.KHUX_PARTY_DIR;
  delete process.env.KHUX_PARTY_DIR;
  try {
    assert.equal(pair.localUserId({ slot: '1' }), 1);
    assert.equal(pair.localPartyId({ party: {} }, { slot: '1' }), 0);
    assert.equal(pair.localUserId({ directory: dir, slot: '1' }), 2);
    assert.equal(pair.localPartyId({}, { directory: dir, slot: '1' }), 0);
  } finally {
    if (oldDirectory === undefined) delete process.env.KHUX_PARTY_DIR;
    else process.env.KHUX_PARTY_DIR = oldDirectory;
  }
  assert.equal(pair.view({ directory: dir, slot: '2' }), null);
  fs.writeFileSync(path.join(dir, 'party-0.json'), JSON.stringify({ generation: 'g',
    party: { partyId: 1, name: 'Synthetic' }, partyLeader: { userName: 'Host', supportUserId: 1 } }));
  fs.writeFileSync(path.join(dir, 'party-request-1.json'), JSON.stringify({ generation: 'g',
    hostSlot: '0', user: { userName: 'Guest', supportUserId: 2 } }));
  fs.writeFileSync(path.join(dir, 'party-approval-1.json'), JSON.stringify({ generation: 'g', hostSlot: '0' }));
  const host = pair.view({ directory: dir, slot: '0' });
  const guest = pair.view({ directory: dir, slot: '1' });
  assert.equal(host.userId, 1);
  assert.equal(guest.userId, 2);
  assert.deepEqual(host.users.map((u) => u.supportUserId), [1, 2]);
  assert.deepEqual(guest.users.map((u) => u.supportUserId), [1, 2]);
  assert.deepEqual(pair.others({ directory: dir, slot: '0' }).map((u) => u.supportUserId), [2]);
  assert.deepEqual(pair.others({ directory: dir, slot: '1' }).map((u) => u.supportUserId), [1]);
  assert.equal(guest.party.leaderUserId, 1);
  checkProfiles(require.resolve('./server'), 1);
  assert.equal(pair.localPartyId({}, { directory: dir, slot: '1' }), 1);
  fs.writeFileSync(path.join(dir, 'party-1.json'), JSON.stringify({ party: { name: 'Other' } }));
  assert.equal(pair.view({ directory: dir, slot: '0' }), null);
  fs.unlinkSync(path.join(dir, 'party-1.json'));
  fs.writeFileSync(path.join(dir, 'party-request-1.json'), JSON.stringify({
    generation: 'g', hostSlot: '1', user: { userName: 'Guest' } }));
  assert.equal(pair.view({ directory: dir, slot: '1' }), null);
  assert.deepEqual(pair.others({ directory: dir, slot: '1' }), []);
  fs.writeFileSync(path.join(dir, 'party-request-1.json'), JSON.stringify({
    generation: 'g', hostSlot: '0', user: { userName: 'Guest' } }));
  fs.unlinkSync(path.join(dir, 'party-approval-1.json'));
  checkProfiles(require.resolve('./server'), 0);
  assert.equal(pair.view({ directory: dir, slot: '0' }), null);
  assert.equal(pair.view({ directory: dir, slot: '1' }), null);
  console.log('PASS party pair view');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
