'use strict';
const { receiveMessageOnPort, workerData } = require('node:worker_threads');
const { localUserId } = require('./party-pair-view');
const record = require('./hosted-record');

const idOf = row => row.userData.user.userId;
function standings(players, week) {
  const rows = [];
  for (const player of players) {
    if (!player) continue;
    const { current, previous, row } = player;
    const score = current?.period === week ? current : previous;
    if (score?.period === week && Number.isSafeInteger(score.lux) && score.lux > 0)
      rows.push({ ...row, lux: score.lux });
  }
  return rank(rows, idOf);
}
function rank(rows, key) {
  rows.sort((a, b) => b.lux - a.lux || key(a) - key(b));
  rows.forEach((r, i) => {
    r.rank = i && rows[i - 1].lux === r.lux ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

// Exchange only the public ranking row and the two relevant weekly totals.
// Each worker remains the sole writer of its character's save.
module.exports = (source, { port = workerData?.hostedPlayer && workerData.ranking,
  id = localUserId(), print = record.print } = {}) => {
  if (!port) return null;
  let self, peer;
  port.on('message', data => { peer = data; });
  port.unref();
  function publish() {
    self = source();
    port.postMessage(self);
  }
  function players() {
    let next;
    while ((next = receiveMessageOnPort(port))) peer = next.message;
    return [self, peer];
  }
  function party(action, week) {
    const joined = require('./party-pair-view').view();
    const key = row => row.party.leaderUserId;
    const parties = require('./party-lux'), pair = players();
    const rows = rank(parties.rows(pair, week, joined), key);
    const leader = self?.group ? id : joined?.party.leaderUserId;
    const own = rows.find(row => key(row) === leader);
    const rankingDatas = action === 'border' || (action === 'own' && !own) ? [] : rows;
    const values = rankingDatas.map(r => [key(r), r.lux, r.rank].join(':')).join(',');
    print(`[weekly-party] ${action} slot=${id - 1} week=${week} rows=${values || 'none'}`);
    if (action === 'detail') return own?.rank || 0;
    const continuing = pair.some(p => p?.group && key(p.group) === leader && p.ended?.period !== week - 1);
    const prior = continuing ? rank(parties.rows(pair, week - 1, null, true), key) : [];
    return { rankingDatas, lastRank: prior.find(r => key(r) === leader)?.rank || 0 };
  }
  function member(userId, week) {
    const row = standings(players(), week).find(r => idOf(r) === userId);
    return { lux: row?.lux || 0, rank: row?.rank || 0 };
  }
  function unions(action, week, pair) {
    const totals = [1, 2, 3, 4, 5].map(unionId => ({ unionId, lux: 0 }));
    for (const player of pair) {
      const period = player?.current?.period === week ? player.current : player?.previous;
      if (period?.period !== week) continue;
      for (const row of totals) {
        const amount = period.unions?.[row.unionId];
        if (Number.isSafeInteger(amount) && amount > 0) row.lux += amount;
      }
    }
    const rows = totals.some(row => row.lux) ? rank(totals, row => row.unionId) : [];
    const values = rows.map(r => [r.unionId, r.lux, r.rank].join(':')).join(',');
    print(`[union-lux] ${action} slot=${id - 1} week=${week} rows=${values || 'none'}`);
    return rows;
  }
  const parade = week => unions('parade', week, players());
  function notice(week) {
    const pair = players();
    return [week, week - 1].map(period => unions('notice', period, pair));
  }
  function view(action, week) {
    const pair = players();
    const own = row => idOf(row) === id;
    if (action !== 'profile') unions('current', week, pair);
    const rows = standings(pair, week);
    const lastRank = standings(pair, week - 1).find(own)?.rank || 0;
    const rankingDatas = action === 'border' ? [] : rows;
    const values = rankingDatas.map(r => [idOf(r), r.lux, r.rank].join(':')).join(',');
    print(`[weekly-lux] ${action} slot=${id - 1} week=${week} rows=${values || 'none'}`);
    if (action === 'profile') {
      const me = rows.find(own);
      return { lux: me?.lux || 0, rank: me?.rank || 0 };
    }
    return { rankingDatas, lastRank };
  }
  function colosseum(course, action) {
    // Each viewer selects a season independently. A kept season can still
    // contain a peer's record after that peer returns to the Story course.
    const entries = [];
    for (const player of players()) {
      const board = player?.colosseum;
      const score = board?.scores[course];
      if (!Number.isSafeInteger(score?.last) || score.last <= 0) continue;
      const arrived = Date.parse(score.bestAt);
      entries.push({ row: board.row, last: score.last, arrived: Number.isFinite(arrived) ? arrived : Infinity });
    }
    entries.sort((a, b) => b.last - a.last || a.arrived - b.arrived || idOf(a.row) - idOf(b.row));
    const rows = entries.map(({ row, last, arrived }, index) => ({
      row, last, arrived, rank: index + 1,
    }));
    const values = rows.map(r => [idOf(r.row), r.last, r.rank].join(':')).join(',');
    print(`[colosseum] ${action} slot=${id - 1} course=${course} rows=${values || 'none'}`);
    return { rows, rank: rows.find(r => idOf(r.row) === id)?.rank || 0 };
  }
  return { publish, view, party, member, parade, notice, colosseum };
};
