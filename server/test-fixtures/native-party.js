'use strict';
const fs = require('node:fs'), path = require('node:path'), lobby = require('../party-lobby');
const { makeMulti, routeMulti } = require('../multi');

// Ordinary unscoped server factories, divergent local sequences, RNG and loadouts.
module.exports = () => {
  const directory = process.env.KHUX_PARTY_DIR = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uc-pair-'));
  const party = require('./lobby-party')(directory);
  party('spring-party', 5);
  const row = { multiId: 7, start: '2020-01-01 00:00:00', end: '2020-01-07 23:00:00',
    stageStartId: [42], stageEndId: [43], weight: [1] };
  const event = { eventKey: 'spring', rows: [row] };
  const slot = i => { process.env.KHUX_PARTY_SLOT = String(i); };
  const tables = [0, 1].map(() => ({
    multiStage: [42, 43].map(id => ({ multiStageId: id, validTimemission: 1,
      timemissionStartId: [id * 10], timemissionEndId: [id * 10 + 1] })),
    multiTimemission: [420, 421, 430, 431].map(timemissionId => ({ timemissionId })),
  }));
  const players = [{ multiRoomSeq: 6 }, { multiRoomSeq: 12 }];
  const api = players.map((player, i) => makeMulti({
    player, ret: () => ({ code: 0 }), send: (_, status, body) => ({ status, body }),
    schedule: () => ({ events: [event] }), serverTime: () => '2020-01-03 12:00:00',
    masterRows: t => tables[i][t] || [], rnd: () => i * 0.99, savePlayer() {},
    stageTreasures: stage => [{ stage, local: i }], stageEnemyDrops: stage => [{ stage, local: i }],
    userPointData: () => ({ count: 10 + i }),
  }));
  function act(i, action) {
    slot(i);
    const current = api[i].current();
    return lobby.change(current, lobby.state(current).scope, action);
  }
  const ready = () => { act(0, 'ready'); act(1, 'ready'); };
  function call(i, route, args = {}) {
    slot(i);
    return api[i].respond(routeMulti('/multi/' + route), {}, { multiId: 7, ...args });
  }
  const create = i => call(i, 'create');
  const close = () => {
    delete process.env.KHUX_PARTY_DIR;
    delete process.env.KHUX_PARTY_SLOT;
    fs.rmSync(directory, { recursive: true, force: true });
  };
  return { directory, slot, call, create, close, act, ready, players, tables, party };
};
