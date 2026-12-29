const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const route = require.resolve('./routes-party-ranking');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'party-discovery-'));
const hostApi = require(route);
delete require.cache[require.resolve(route)];
const guestApi = require(route);
const host = { name: 'Synthetic Host', unionId: 1 };
const guest = { name: 'Synthetic Guest', unionId: 1 };
const filters = { playStyle: 0, rank: 0, agreeType: 0, memberCount: 0 };

function call(api, player, slot, url, body = {}, override) {
  const res = {};
  const kind = api.routePartyRanking(url);
  assert.ok(kind);
  api.respondPartyRanking({
    player, partyDiscovery: override === undefined ? { directory, slot } : override,
    send: (r, status, data) => { r.status = status; r.data = data; },
    ret: () => ({ code: 0 }), serverTime: () => '2026-12-22 05:00:00',
    realNow: () => Date.now(), outTime: () => '2026-12-22 05:00:00',
    savePlayer: () => {}, addPresent: () => {},
    selfElement: () => ({ supportUserId: 1, userName: player.name, unionId: player.unionId,
      partyId: 1, userMedal: {}, userSkills: [], userAvatar: {} }),
  }, res, kind, url, body);
  assert.equal(res.status, 200);
  return res.data;
}

try {
  call(hostApi, host, '0', '/party/create', { name: 'Synthetic Party', playStyle: 2, agreeType: 2 });
  const open = call(guestApi, guest, '1', '/party/search/active', filters).partyList;
  assert.equal(open.length, 1);
  assert.equal(open[0].party.name, 'Synthetic Party');
  assert.equal(open[0].partyLeader.userName, host.name);
  const file = path.join(directory, 'party-0.json');
  const published = fs.readFileSync(file, 'utf8');
  const target = () => call(guestApi, guest, '1', '/party/member/list', { partyId: 1 });
  for (const [field, key] of [['party', 'partyId'], ['party', 'leaderUserId'],
    ['partyLeader', 'supportUserId'], ['partyLeader', 'partyId']]) {
    const stale = JSON.parse(published);
    stale[field][key] = 2;
    fs.writeFileSync(file, JSON.stringify(stale));
    assert.deepEqual(target().partyUserList, []);
  }
  fs.writeFileSync(file, published);
  assert.deepEqual(target().partyUserList, [open[0].partyLeader]);
  assert.equal(open[0].party.chatEndpointUrl, '');
  assert.equal(call(guestApi, guest, '1', '/party/search/active', { ...filters, playStyle: 1 }).partyList.length, 0);
  guest.unionId = 2;
  assert.equal(call(guestApi, guest, '1', '/party/search/active', filters).partyList.length, 0);
  guest.unionId = 1;
  call(hostApi, host, '0', '/party/leave');
  assert.equal(call(guestApi, guest, '1', '/party/search/active', filters).partyList.length, 0);
  host.party = { name: 'Restored', message: '', playStyle: 2, agreeType: 2, createDate: Date.now() };
  call(hostApi, host, '0', '/party/login');
  assert.equal(call(guestApi, guest, '1', '/party/search/active', filters).partyList[0].party.name, 'Restored');
  const disabled = { name: 'Disabled', unionId: 1 };
  call(hostApi, disabled, '0', '/party/create', { name: 'Disabled' }, {});
  assert.equal(call(guestApi, guest, '1', '/party/search/active', filters).partyList[0].party.name, 'Restored');
  const unavailable = { name: 'Unavailable', unionId: 1 };
  fs.writeFileSync(path.join(directory, 'blocking'), 'x');
  call(hostApi, unavailable, '0', '/party/create', { name: 'Unavailable' },
    { directory: path.join(directory, 'blocking'), slot: '0' });
  assert.equal(unavailable.party.name, 'Unavailable');
  console.log('PASS party discovery');
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
