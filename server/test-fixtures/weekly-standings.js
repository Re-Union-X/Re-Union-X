'use strict';
const assert = require('node:assert/strict');

// Compare the actual game endpoints with the Lux earned through stage clears.
module.exports = async (web, scores, last = [0, 0]) => {
  const order = [1, 2].filter(id => scores[id - 1] > 0)
    .sort((a, b) => scores[b - 1] - scores[a - 1]);
  const expected = order.map(id => [id, scores[id - 1], 1 + scores.filter(n => n > scores[id - 1]).length]);
  for (const [slot, api] of web.entries()) {
    for (const [path, key] of [['lux', 'luxRanking'], ['lux/own', 'luxRanking'],
      ['weekly/user', 'luxRankingWeekly'], ['weekly/user/own', 'luxRankingWeeklyOwn']]) {
      const view = (await api.call('/ranking/' + path))[key];
      assert.deepEqual(view.rankingDatas.map(r => [r.userData.user.userId, r.lux, r.rank]), expected,
        'week standings for ' + path + ' on slot ' + slot);
      assert.equal(view.lastRank, last[slot]);
    }
    const border = (await api.call('/ranking/lux/border')).luxRankingBorder;
    assert.deepEqual(border.rankingDatas, []);
    const profile = await api.call('/user/profile');
    assert.equal(profile.userData.user.userId, slot + 1);
    assert.deepEqual(profile.userRanking, { lux: scores[slot], rank: expected.find(r => r[0] === slot + 1)?.[2] || 0 });
  }
};
