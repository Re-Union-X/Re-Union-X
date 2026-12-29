'use strict';
const assert = require('node:assert/strict');
const { MessageChannel } = require('node:worker_threads');
const fs = require('node:fs');
const rules = require('./pvp-rules');
const routes = require('./routes-pvp');
const source = fs.readFileSync(require.resolve('./server'), 'utf8');
const start = source.indexOf('var arenaSeats =');
const end = source.indexOf('function keybladeSeries(', start);
assert.ok(start >= 0 && end > start);
const factory = source.slice(start, end);
let day = 14;
const event = { pvpId: 7, rankingId: 70, validHoldKeyblade: 1, holdKeyblade: [100],
  startTime: '2018-01-01 00:00:00', scoreStartReward: 1, scoreEndReward: 1 };
const reward = { scoreRewardId: 1, score: 100, validReward: 1, type: [3], id: [901], num: [2] };

// Execute the server's PvP factory with two synthetic saves and public decks.
function seat(id, arena, player = {}) {
  let disk;
  const name = 'Seat' + id;
  const publicName = { userId: id, nativeUserId: 1, userName: name, gender: id, comment: 'local-only' };
  const userData = {
    user: publicName, userPoint: { hp: 500 * id, maxHp: 500 * id, money: 900 + id, attack: 30 * id },
    userDetail: { level: id * 3, playTimezones: [id], pvpClass: 0, isPet: 0 },
    stageResumption: { resumptionStatus: 0, stageId: 0 }, medalResumption: { userShuffleSkills: [], resumptionStatus: 0 },
  };
  const deps = {
    player, savePlayer: () => { disk = JSON.stringify(player); },
    masterRows: n => ({ pvp: [event], pvpScoreReward: [reward] })[n] || [],
    realNow: () => day, clock: { dayIndex: d => d, weekIndex: d => Math.floor(d / 7) },
    serverTime: () => '2026-12-21', sessionRealMs: () => day, ret: () => ({ code: 0 }),
    ownedKeyblades: () => [{ userKeybladeId: 5, keybladeId: 100 }], pvpOpponentCtx: null,
    routesPvp: ctx => routes({ ...ctx, storyDate: () => '2020-01-01', ownedSeries: () => new Set([100]),
      fakeWeek: () => ({ start: 0, end: 1 }), seriesOf: x => x, petOn: () => true, petBaseSlot: () => 0, vipActive: () => false, slots: () => 3,
      deckMedals: () => [11, 12, 13].map(userMedalId => ({ userMedalId, attack: 1 })),
      normalDeck: () => [11], clearBody: () => ({}), missionCount: () => player.count = (player.count || 0) + 1,
      addPresent: () => player.prizes = (player.prizes || 0) + 1,
      playerSnapshot: () => ({
        element: { supportUserId: 1, userName: name, hidden: true }, userData,
        guiltBurstLv: id, userKeyblades: ctx.ownedKeyblades(),
        userMedals: [11, 12, 13].map(userMedalId => ({ userMedalId, medalId: id * 100 + userMedalId })),
        power: { 13: { attack: 40, defense: 10 }, 12: { attack: 100 * id, defense: 51 } }, userAvatar: { gender: id }, emblemIds: [],
      }),
    }),
    require: key => key === './hosted-pvp'
      ? data => require(key)(data, { arena, id }) : require(key),
  };
  const api = new Function(...Object.keys(deps), factory + 'return pvp();')(...Object.values(deps));
  const call = (path, body) => api.respond(path, body ? 'POST' : 'GET', body).body;
  return { call, saved: () => JSON.parse(disk), player };
}
function match(a, b, peer) {
  const cards = a.call('/pvp/vs_list').vsUsers;
  assert.equal(cards.length, 3);
  const card = cards.find(x => x.supportUser.userName === 'Seat' + peer);
  assert.ok(card, 'hosted panel must list the other saved team');
  assert.equal(card.attackAverage, peer * 100);
  assert.equal(card.supportUser.hidden, undefined);
  assert.equal(card.supportUser.userMedal.medalId, peer * 100 + 12);
  const start = a.call('/pvp/start', { vsUserId: card.supportUser.supportUserId }).pvp;
  assert.equal(start.userData.user.userId, peer);
  assert.equal(start.userMedals[0].medalId, peer * 100 + 12);
  assert.equal(start.userDecks[0].deckMedals[0], start.userMedals[0].userMedalId);
  const team = start.userDecks[0];
  const resolve = n => n && start.userMedals.find(m => m.userMedalId === n).medalId;
  assert.equal(resolve(team.petBaseSlotMedal), peer * 100 + 13);
  assert.deepEqual(team.deckMedals.map(resolve), [peer * 100 + 12, peer * 100 + 11, 0]);
  const data = start.userData;
  const template = a.call('/ranking/pvp').pvpRanking.rankingDatas.find(x => x.userData.user.userId === peer);
  assert.deepEqual(Object.keys(data.userPoint), ['hp', 'maxHp', 'money', 'attack']);
  assert.equal(data.userPoint.hp, 500 * peer);
  assert.equal(data.userPoint.money, 900 + 3 - peer);
  assert.equal(data.userDetail.level, peer * 3);
  assert.equal(data.user.gender, peer);
  assert.deepEqual(data.medalResumption, { userShuffleSkills: [], resumptionStatus: 0 });
  assert.equal(data.stageResumption.stageId, 0);
  assert.deepEqual(template.userData.user, data.user);
  assert.equal(template.userData.userDetail.level, peer * 3);
  assert.equal(template.userData.userDetail.pvpClass, 1);
  assert.deepEqual(template.userData.userDetail.playTimezones, [3 - peer]);
  const published = JSON.stringify(b.saved().pvp.arena);
  assert.ok(!published.includes('local-only'));
  assert.ok(!published.includes('playTimezones'));
  assert.ok(!published.includes('Resumption'));
  const before = b.saved();
  const result = a.call('/pvp/clear', { resultType: 1 });
  assert.equal(result.userPvpRanking.point, 100);
  assert.deepEqual(a.call('/pvp/clear', { resultType: 1 }).userPvpRanking, result.userPvpRanking);
  assert.deepEqual(b.saved(), before);
  assert.equal(a.saved().count, 1);
  assert.equal(a.saved().prizes, 1);
  assert.equal(a.saved().pvp.days[day], 1);
}
const { port1, port2 } = new MessageChannel();
try {
  const a = seat(1, port1), b = seat(2, port2);
  for (const seat of [a, b]) {
    seat.call('/pvp/keyblade', { userDecks: [{ userDeckId: rules.pvpDeckId(5), medals: [12, 0, 11], petBaseSlotMedal: 13 }] });
    seat.call('/pvp/entry', {});
  }
  match(a, b, 2);
  match(b, a, 1);
  console.log('PASS hosted reverse PvP through the server factory');
} finally { port1.close(); port2.close(); }

// Both slots restore without resubmitting teams. Repeated requests keep the settled receipt.
function reopen(one, two, check) {
  const { port1, port2 } = new MessageChannel();
  try {
    check(seat(1, port1, one), seat(2, port2, two));
  } finally { port1.close(); port2.close(); }
}
const post = (who, medals) => who.call('/pvp/keyblade', {
  userDecks: [{ userDeckId: rules.pvpDeckId(5), medals }],
});
const team = a => a.call('/pvp/vs_list').vsUsers.find(c => c.supportUser.userName === 'Seat2');
let left, right;
reopen({}, {}, (a, b) => {
  post(a, [12]);
  assert.equal(team(a), undefined, 'unregistered opponent stays generated');
  post(b, [12]);
  const old = team(a);
  assert.ok(old, 'confirmed deck should be visible before another entry');
  post(b, [11, 12]);
  const attack = a.call('/pvp/start', { vsUserId: old.supportUser.supportUserId }).pvp;
  assert.equal(attack.userMedals[0].medalId, 212);
  assert.equal(a.call('/pvp/clear', { resultType: 2 }).userPvpRanking.point, 10);
  assert.equal(a.saved().prizes, undefined);
  assert.equal(a.saved().pvp.arena['2:7'].results[0].defenderId, 2);
  left = a.saved();
  right = b.saved();
});
reopen(left, right, (a, b) => {
  assert.equal(a.call('/pvp').pvp.pvpPoint, 10);
  assert.equal(a.call('/pvp').pvp.numParticipant, 2);
  assert.equal(b.call('/pvp').pvp.pvpPoint, 0);
  assert.equal(a.call('/pvp/clear', { resultType: 1 }).userPvpRanking.point, 10);
  assert.equal(a.player.count, 1);
  const card = team(a);
  const id = card.supportUser.supportUserId;
  const attack = a.call('/pvp/start', { vsUserId: id }).pvp;
  assert.equal(attack.userMedals[0].medalId, 211);
  a.call('/pvp/clear', { resultType: 1 });
  assert.equal(a.saved().pvp.days[day], 2);
  assert.equal(a.saved().pvp.points[2], 110);
  assert.equal(a.saved().prizes, 1);
  day += 7;
  assert.equal(a.call('/pvp/start', { vsUserId: id }).pvp, undefined);
  assert.equal(team(a), undefined);
});

// Unit level: identities come from the hosted context. No ladder exists in standalone mode.
const bind = require('./hosted-pvp');
assert.deepEqual(bind({}), {});
const pair = new MessageChannel();
try {
  const host = { pvp: {} }, guest = { pvp: {} };
  const a = bind(host, { id: 1, arena: pair.port1 }).sharedPvp;
  const b = bind(guest, { id: 2, arena: pair.port2 }).sharedPvp;
  a.enter('1:7', 1, { name: 'First' });
  a.publish();
  b.enter('1:7', 2, { name: 'Second' });
  b.publish();
  assert.equal(b.rank('1:7', 2), 2);
  b.record('1:7', 2, 1, 1, 1, 100);
  b.record('1:7', 2, 1, 1, 1, 200);
  b.publish();
  assert.equal(a.rank('1:7', 2), 1);
  assert.equal(a.results('1:7').length, 1);
  assert.equal(a.rows('1:7')[0].point, 100);
  a.enter('9:8', 1, { name: 'Later' });
  assert.equal(a.rank('1:7', 1), undefined);
} finally { pair.port1.close(); pair.port2.close(); }
