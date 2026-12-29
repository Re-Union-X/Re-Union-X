'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
module.exports = async (web, controls, phase) => {
  const act = async (i, party, lux, retry) => {
    controls[i].postMessage({ party, stageId: 1010, lux, retry });
    await once(controls[i], 'message');
  };
  const check = async (expected, own, last = [0, 0]) => {
    for (const [i, api] of web.entries()) {
      const board = (await api.call('/ranking/party')).partyRanking;
      assert.equal(board.lastRank, last[i], 'previous Party rank on slot ' + i);
      assert.deepEqual(board.rankingDatas.map(r =>
        [r.party.leaderUserId, r.lux, r.rank, r.party.memberCount]), expected, 'earned Party Lux on slot ' + i);
      assert.equal(new Set(board.rankingDatas.map(r => r.party.partyId)).size, expected.length);
      assert.equal((await api.call('/party/detail')).rank, own[i]);
      const mine = (await api.call('/ranking/party/own')).partyRankingOwn;
      assert.equal(mine.lastRank, last[i]);
      assert.deepEqual(mine.rankingDatas, own[i] ? board.rankingDatas : []);
      assert.deepEqual((await api.call('/ranking/party/border')).partyRankingBorder.rankingDatas, []);
    }
  };
  if (phase === 'party-new-week') {
    await check([], [0, 0], [2, 1]);
    await act(0, null, 15);
    await act(1, null, 10);
    await check([[1, 15, 1, 1], [2, 10, 2, 1]], [1, 2], [2, 1]);
    await act(1, 'partyleave');
    await act(1, 'partycreate');
    await check([[1, 15, 1, 1]], [1, 0], [2, 0]);
    console.log('PASS Party Last Week after rollover, new progress and rival recreation');
  } else if (phase === 'first') {
    await act(0, 'partycreate');
    await check([], [0, 0]);
    await act(0, null, 12);
    await act(1, null, 30); // earned before joining
    await check([[1, 12, 1, 1]], [1, 0]);
    await act(1, 'join');
    await act(1, null, 5);
    await act(1, null, 5, true);
    await check([[1, 17, 1, 2]], [1, 1]);
    for (const api of web) {
      const members = (await api.call('/party/member/list')).partyUserList;
      assert.deepEqual(members.map(m => [m.supportUserId, m.userRanking.lux, m.userRanking.rank]).sort(),
        [[1, 214, 1], [2, 136, 2]]);
    }
  } else {
    await check([[1, 17, 1, 1]], [1, 0]);
    await act(1, null, 99);
    await check([[1, 17, 1, 1]], [1, 0]);
    await act(0, 'partylogin');
    await act(1, 'join');
    await act(1, null, 3);
    await check([[1, 20, 1, 2]], [1, 1]);
    await act(1, 'partyleave');
    await act(1, 'partycreate');
    await act(1, null, 22);
    await check([[2, 22, 1, 1], [1, 20, 2, 1]], [2, 1]);
    await act(0, 'partyleave');
    await act(0, 'partycreate');
    await act(0, null, 2);
    await check([[2, 22, 1, 1], [1, 2, 2, 1]], [2, 1]);
    console.log('PASS weekly Party totals, membership, retries, durable credits and new leaders');
  }
};
