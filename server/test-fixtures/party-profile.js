const assert = require('node:assert/strict');
const fs = require('node:fs');

// Exercise the stock profile response with synthetic players, without starting the server.
module.exports = function profileReader(server, pair) {
  const source = fs.readFileSync(server, 'utf8');
  function definition(name) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf('\n}', start);
    assert.ok(start >= 0 && end > start, name);
    return source.slice(start, end + 2);
  }
  const empty = () => ({});
  const deps = { partyPair: pair, weeklyBoard: null, player: { name: 'Same Name' }, DEFAULT_COMMENT: '',
    serverTime: () => '2026-12-23', USER_RECORD_KEYS: [], ret: empty, petOn: () => false,
    userPointData: empty, userDetailData: empty, userMedalsData: empty, userSkillsData: empty,
    userAvatarData: empty, userKeybladeData: empty, favoriteKeyblade: empty,
    send: (res, status, body) => { assert.equal(status, 200); res.body = body; } };
  const profile = new Function(...Object.keys(deps),
    definition('userObject') + '\n' + definition('respondUserProfile') + '\nreturn respondUserProfile;'
  )(...Object.values(deps));
  return () => {
    const res = {};
    profile(res);
    assert.deepEqual(res.body.userRanking, { lux: 0, rank: 0 });
    return res.body;
  };
};
