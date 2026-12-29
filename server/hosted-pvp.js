'use strict';
const { workerData, receiveMessageOnPort } = require('node:worker_threads');
const { localUserId } = require('./party-pair-view');
const { createSharedLadder } = require('./pvp-rules');

// Each worker persists only its own public defence and its own counted clears.
// Replay in logical order, breaking simultaneous ties by seat, even after a cold start.
module.exports = (player, { arena = workerData?.hostedPlayer && workerData.arena, id = localUserId() } = {}) => {
  if (!arena) return {};
  arena.unref();
  let peer = {};
  const mine = () => player.pvp?.arena || {};
  function publish() { arena.postMessage(mine()); }
  publish();

  function read(key) {
    let packet;
    while ((packet = receiveMessageOnPort(arena))) peer = packet.message;
    const ladder = createSharedLadder();
    const entries = [[id, mine()[key]], [3 - id, peer[key]]].filter(([, row]) => row);
    entries.sort(([a, x], [b, y]) => x.order - y.order || a - b);
    const events = [];
    let order = 0;
    for (const [seat, row] of entries) {
      ladder.enter(key, seat, row.team);
      order = Math.max(order, row.order);
      for (const result of row.results) {
        events.push({ ...result, seat });
        order = Math.max(order, result.order);
      }
    }
    events.sort((a, b) => a.order - b.order || a.seat - b.seat);
    for (const r of events) ladder.record(key, r.seat, r.defenderId, r.seq, r.status, r.point);
    return { ladder, order };
  }
  const sharedPvp = {
    enter(key, seat, team) {
      const { order } = read(key);
      const weeks = player.pvp.arena ||= {};
      for (const old of Object.keys(weeks)) {
        if (Number(old.split(':')[0]) < Number(key.split(':')[0]) - 7) delete weeks[old];
      }
      const row = weeks[key] ||= { order: order + 1, results: [] };
      row.team = team;
    },
    record(key, seat, defenderId, seq, status, point) {
      const { order } = read(key);
      const row = mine()[key];
      if (!row || row.results.some(r => r.seq === seq)) return;
      row.results.push({ defenderId, seq, status, point, order: order + 1 });
    },
  };
  for (const name of ['rows', 'rank', 'count', 'results']) {
    sharedPvp[name] = (key, ...args) => read(key).ladder[name](key, ...args);
  }
  return { pvpPlayerId: id, sharedPvp: { ...sharedPvp, publish } };
};
