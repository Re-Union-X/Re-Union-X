'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const routes = require('./routes-raid');
const { coinRows } = require('./raid-rewards');

const date = '2019-10-07';
const event = { key: 'weekly/Beginner', censusId: 'weekly', available: true,
  stageId: 980001, evStageId: 8001, enemyId: 2000010, tier: 'Beginner',
  modelId: 7, upMinutes: 20, useAp: 10, questAp: [0, 5, 90], start: date, end: '2019-10-13' };
const { enemyId, stageId } = event;
const { victory, mvp, all } = coinRows({ enemyId, date, tier: event.tier, level: 1 });
const tables = {
  stage: [{ stageId }],
  raidEnemy: [1000, 100].map((hp, i) => ({
    raidEnemyId: enemyId + i, weakness: i + 1, validGrowth: 1, baseLv: [1], hp: [hp],
    validParts: i ? 0 : 1, parts: [enemyId + 1], rewardId: [victory.raidRewardId],
    mvpRewardId: [mvp.raidRewardId], destroyAllRewardId: [all.raidRewardId],
  })),
  raidReward: [victory, mvp, all],
};
const users = [1, 2].map(userId => ({ userId, name: 'Tester ' + userId, level: 7, userAvatar: {} }));
const file = path.join(require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(), 'raid-')), 'pair.json');
const lock = new Int32Array(new SharedArrayBuffer(4));
let application = 9, generationTag = 'synthetic', hostRun = 'first';
let now = Date.parse('2026-10-27T10:00:00Z');
function character(id, player = { ap: 100, lux: 0, titles: [] }) {

  const view = () => player.left ? null : ({ generation: generationTag, createdAt: 42, userId: id, users: [users[0], { ...users[1], partyApplicantId: application }] });
  const api = routes({
    rules: player.rules,
    assistance: { file, lock, view, id, run: hostRun }, player, savePlayer() {},
    masterRows: name => tables[name] || [], raidIndex: () => ({ entries: [event], models: player.demos }),
    storyWeek: () => ({ shopFrom: player.week || date, shopTo: player.week || event.end }), realNow: () => now,
    serverTime: () => now, serverTimeAt: ms => ms, clock: { monthIndex: () => 1 },
    raidUser: () => users[id - 1], ret: () => ({}), send: (res, code, body) => { res.data = body; },
    userPointData: () => ({ ap: player.ap }), userDetailData: () => ({}), stageResumptionData: () => ({}),
    apNow: () => player.ap, changeAp: d => { player.ap += d; }, beginBattle: k => { player.deck = k; },
    battlePoints: (p, burst, factor) => { player.lux += p.lux * factor; return p.lux * factor; },
    rng: () => 0.99, guiltLists: () => ({}), medalCount: () => 0, medalCap: () => 100,
    inventorySnapshot: () => ({}), grantItem: it => { player.coins = (player.coins || 0) + it.num; },
    onDefeat: () => { player.kills = (player.kills || 0) + 1; },
    inventoryBlocks: () => ({ userTitles: [] }), supportUsers: () => [], log() {},
  });
  function call(name, body) {
    const res = {};
    api[name](res, body);
    return res.data;
  }
  return { player, call, spawn() { api.onStageClear(stageId, { raidPoint: 9000 }); return player.raid.boss.raidId; } };
}

const owner = character(1), helper = character(2);
const raidId = owner.spawn();
assert.equal(helper.call('notice').raidNotice.isOthersRaid, 0);
assert.equal(owner.call('list').raids[0].isRelief, 0, 'unpublished encounter');
owner.call('start', { raidId, userKeybladeId: 3 });
owner.call('clear', { parts: [], getPoint: { lux: 0 } });
assert.equal(helper.call('notice').raidNotice.isOthersRaid, 1, 'Giving up should publish the active Party request');
assert.equal(owner.call('list').raids[0].isRelief, 1, 'finder sees the published help request');
const requests = helper.call('list').raids;
assert.equal(requests.length, 1);
assert.equal(requests[0].discoverer.userId, 1);
assert.equal(requests[0].raid.raidId, raidId);
const entered = helper.call('start', { raidId, userKeybladeId: 8 });
assert.equal(entered.raid.parts[0].hp, 1000);
assert.equal(helper.player.deck, 8);
assert.equal(owner.player.deck, 3);
helper.call('clear', { parts: [{ partsId: 1, hp: 600, damage: 400 }], getPoint: { lux: 200 } });
assert.equal(owner.call('list').selfRaid.raid.parts[0].hp, 600);
assert.equal(helper.player.lux, 200);
assert.equal(owner.player.lux, 0);

// A worker may stop between publishing the raid and replacing its own save.
function interruptedRename() {
  const fs = require('node:fs'), store = require('./raid-store');
  const save = file + '.character', profiles = [save, file + '.guest'];
  const options = { ...store.hosted(profiles), id: 1, save };
  fs.writeFileSync(save, JSON.stringify({ ap: 20 }));
  const rename = fs.renameSync;
  try {
    fs.renameSync = (a, b) => {
      if (b === save) throw Error('worker stopped');
      rename(a, b);
    };
    assert.throws(() => store.update(options, { raid: {}, ap: 10 }, s => { s.sequence++; }), /worker stopped/);
  } finally { fs.renameSync = rename; }
  const before = fs.readFileSync(save);
  assert.equal(JSON.parse(before).ap, 20);
  fs.writeFileSync(save, JSON.stringify({ ap: 90 }));
  assert.throws(() => store.hosted(profiles), /original character/);
  assert.equal(JSON.parse(fs.readFileSync(save)).ap, 90);
  fs.writeFileSync(save, before);
  store.hosted(profiles);
  assert.equal(JSON.parse(fs.readFileSync(save)).ap, 10);
  fs.writeFileSync(save, JSON.stringify({ ap: 8 }));
  store.hosted(profiles);
  assert.equal(JSON.parse(fs.readFileSync(save)).ap, 8, 'recovery cannot overwrite later play');
}
interruptedRename();

function overlap() {
  const progress = require('./raid-progress');
  const boss = { parts: [{ partsId: 1, hp: 1000 }, { partsId: 2, hp: 100 }], endsAt: now + 20000, fights: 1 };
  const row = { boss, characters: {}, people: {} }, attempts = [{}, {}];
  users.forEach((u, i) => progress.enter({ id: u.userId, key: String(i), user: () => u }, row, attempts[i], now));
  progress.finish(row, 2, attempts[1].attempt, [{ partsId: 1, hp: 500 }], now);
  const out = progress.finish(row, 1, attempts[0].attempt, [{ partsId: 1, hp: 500 }], now);
  assert.equal(out.victory, true);
  assert.equal(row.mvp, 2, 'first to reach tied score');
  assert.equal(row.all, false);
  assert.equal(row.people[1].damage, 500);
  assert.equal(row.people[2].damage, 500);
}
overlap();

assert.equal(helper.player.ap, 90);
assert.equal(owner.player.ap, 100);
helper.call('start', { raidId });
helper.call('clear', { parts: [{ partsId: 1, hp: 0 }, { partsId: 2, hp: 0 }], getPoint: { lux: 100 } });
assert.equal(owner.call('list').raids.length, 0, 'winner must remove the request from both lists');
assert.equal(owner.player.raid.levels[event.key], 2);
assert.equal(helper.player.raid.levels[event.key], undefined);
assert.equal(owner.player.raid.pending.length, 1);
assert.equal(helper.player.raid.pending.length, 1);
assert.equal(helper.player.ap, 80);
assert.equal(helper.player.lux, 300);
const result = owner.call('member', { raidId });
assert.equal(result.mvpUserId, 2);
assert.deepEqual(result.cooperators.map(c => c.damage), [0, 1100]);


function claim(c, expected) {
  assert.equal(c.call('reward').raidRewards.length, 1);
  assert.equal(c.call('reward').raidRewards.length, 0);
  assert.equal(c.player.coins, expected);
}
claim(owner, 180);
claim(helper, 180);
assert.equal(owner.player.kills, 1);
assert.equal(helper.player.kills, 1);
const giveUp = (c, raidId) => {
  c.call('start', { raidId });
  c.call('clear', { parts: [], getPoint: { lux: 0 } });
};
const other = helper.spawn(), next = owner.spawn();
assert.notEqual(other, next);
giveUp(helper, other);
giveUp(owner, next);
assert.equal(owner.call('list').raids.length, 2);
helper.player.left = true;
assert.equal(helper.call('list').raids.length, 1);
assert.equal(helper.call('start', { raidId: next }).raid, undefined);
helper.player.left = false;
helper.player.week = '2018-01-01';
assert.equal(helper.call('list').raids.length, 1, 'another week');
assert.equal(helper.call('start', { raidId: next }).raid, undefined);
delete helper.player.week;

const hit = hp => ({ parts: [{ partsId: 1, hp }], getPoint: { lux: 4000000000 } });
helper.call('start', { raidId: next });
helper.call('clear', hit(900));
owner.call('start', { raidId: next });
helper.call('start', { raidId: next });
owner.call('clear', hit(0));
assert.equal(helper.call('list').raids.length, 1);
assert.equal(helper.call('list').selfRaid.raid.raidId, other);
const restarted = character(2, JSON.parse(JSON.stringify(helper.player)));
const delayed = restarted.call('clear', hit(200));
assert.equal(delayed.raidTimeStatus, 4, 'another player already won while the helper was inside');
assert.equal(delayed.getLux, 4000000000);
assert.equal(restarted.call('clear', hit(200)).getLux, 0);
assert.equal(restarted.player.lux, 8000000300);
assert.equal(restarted.call('member', { raidId: next }).mvpUserId, 1);
assert.equal(restarted.player.raid.pending[0].mvpId, 0);
claim(restarted, 300);
claim(owner, 330);
assert.equal(restarted.player.kills, 2);
assert.equal(restarted.call('start', { raidId: next }).ret.sessionTO, true);
assert.equal(restarted.player.raid.boss.raidId, other);

function reconnectAndExpiry() {
  const request = { raidId: other };
  const paid = owner.call('start', request);
  assert.equal(paid.raid.useAp, 10);
  const remaining = owner.player.ap;
  const reloaded = character(1, JSON.parse(JSON.stringify(owner.player)));
  const resumed = reloaded.call('start', request);
  assert.equal(resumed.raid.raidId, other, 'a dropped start response must resume the same battle');
  assert.equal(reloaded.player.ap, remaining, 'resume without another debit');
  now += 21 * 60000;
  assert.equal(restarted.call('start', request).raid.raidId, 0, 'published expired owner cannot start a fresh battle');
  assert.equal(reloaded.call('clear', hit(1)).raidTimeStatus, 2);
  assert.equal(reloaded.call('list').raids.length, 0);
  assert.equal(reloaded.call('reward').raidRewards.length, 0);
}
reconnectAndExpiry();

// A failed transaction may change Lux and personal progress before committing.
// A second request in that same worker must retry from the previous balance.
function interruptedGrant() {
  const store = require('./raid-store'), profile = { raid: { pending: ['once'] }, lux: 5 };
  const options = { file: file + '.selection', lock, id: 2 };
  assert.throws(() => store.update(options, profile, state => {
    state.sequence++;
    profile.raid.pending.pop();
    profile.lux += 10;
    throw Error('inventory unavailable');
  }), /inventory unavailable/);
  assert.deepEqual(profile, { raid: { pending: ['once'] }, lux: 5 });
  store.update(options, profile, state => {
    assert.equal(state.sequence, 0);
    state.sequence++;
    profile.raid.pending.pop();
    profile.lux += 10;
  });
  assert.equal(profile.lux, 15);
}
interruptedGrant();

function approvalBoundary() {
  const scratch = { profiles: { 1: 'alpha', 2: 'beta' }, raids: {}, sequence: 1 };
  const actor = { character: 'alpha' }, guest = { character: 'beta' };
  let generation = 'first', slot = 1, run = 'one', approved = true, applicant = 3;
  function session() {
    const options = { id: slot, run, view: () => approved && ({ generation, createdAt: 12,
      users: [{ userId: 1 }, { userId: 2, partyApplicantId: applicant }] }) };
    return require('./raid-session').session(scratch, options, slot === 1 ? actor : guest, () => users[slot - 1], now, () => true);
  }
  session().publish({ raidId: 72, endsAt: now + 1000, parts: [{ hp: 100, maxHp: 100 }] });
  slot = 2;
  assert.ok(session().lookup(72));
  approved = false;
  assert.equal(session().lookup(72), null);
  approved = true;
  applicant++;
  assert.equal(session().lookup(72), null, 'replacement request needs a new publication');
  generation = 'second';
  assert.equal(session().lookup(72), null, 'new generation on the same host');
  run = 'two';
  assert.ok(session().lookup(72), 'same characters approved in a fresh run');
  guest.character = 'gamma';
  assert.equal(session().lookup(72), null, 'replaced profile');
}
approvalBoundary();

// After quitting while inside an expired help attempt, choosing a different
// encounter must not keep that old attempt open forever.
function leaveAttempt() {
  const caller = character(1), partner = character(2);
  partner.call('list');
  const old = caller.spawn();
  giveUp(caller, old);
  assert.equal(partner.call('start', { raidId: old }).raid.raidId, old);
  now += 30 * 60000;
  partner.call('list');
  const fresh = partner.spawn();
  assert.equal(partner.call('start', { raidId: fresh }).raid.raidId, fresh);
  partner.call('clear', hit(400));
  assert.equal(partner.call('list').selfRaid.raid.parts[0].hp, 400);
  assert.equal(caller.call('reward').raidRewards.length, 0);
}
leaveAttempt();

// The first attempt happens before the request is visible. Its main HP
// reduction still decides MVP and the participant's result.
function earlierDamage() {
  const finder = character(1), guest = character(2);
  guest.call('notice');
  const id = finder.spawn();
  finder.call('start', { raidId: id });
  finder.call('clear', hit(100));
  guest.call('start', { raidId: id });
  guest.call('clear', hit(0));
  const report = guest.call('member', { raidId: id });
  assert.equal(report.mvpUserId, 1);
  assert.deepEqual(report.cooperators.map(x => x.damage), [900, 100]);
  assert.equal(guest.player.raid.pending[0].mvpId, 0);
  assert.equal(guest.player.raid.pending[0].partAllId, 0);
}
earlierDamage();


function windowIdentity() {
  const windows = require('./raid-windows');
  const old = { ...event };
  Object.assign(event, { family: 'monthly (30-minute)', jp: true, start: '2017-07-01', end: '2017-07-31' });
  const rules = { ...windows.DEFAULT, costRule: windows.ORIGINAL_WINDOWS };
  const actor = slot => character(slot, { rules, raid: { kept: event.censusId }, week: date, ap: 100, lux: 0, titles: [] });
  const creator = actor(1), assistant = actor(2);
  const counter = 'cat:' + event.key;
  now = Date.parse('2026-10-27T03:05:00Z');
  assistant.call('list');
  const id = creator.spawn();
  giveUp(creator, id);
  assert.equal(windows.stateAt(event, now, rules).inside, true);
  assert.equal(creator.player.raid.boss.occ, event.start + '@2026-10-27#0');
  assert.equal(assistant.call('list').raids.length, 1, 'same JP monthly window');
  assistant.call('start', { raidId: id });
  assistant.call('clear', hit(0));
  creator.call('notice');
  assert.equal(creator.player.raid.levels[counter], 2);
  assert.equal(assistant.player.raid.levels[counter], undefined);
  now = Date.parse('2026-10-27T03:20:00Z');
  const more = creator.spawn();
  giveUp(creator, more);
  now = Date.parse('2026-10-27T03:30:00Z');
  assert.equal(windows.stateAt(event, now, rules).inside, false);
  assert.equal(assistant.call('list').raids.length, 0);
  assert.equal(assistant.call('start', { raidId: more }).raid, undefined);
  now = Date.parse('2026-10-27T05:05:00Z');
  creator.call('list');
  const outside = creator.spawn();
  giveUp(creator, outside);
  assert.equal(assistant.call('list').raids[0].raid.level, 1, 'outside uses a separate counter');
  assistant.call('start', { raidId: outside });
  assert.equal(assistant.call('clear', hit(0)).getLux, 4000000000);
  creator.call('notice');
  assert.equal(creator.player.raid.levels[counter + '~out'], 2);
  assert.equal(creator.player.raid.levels[counter], 2);
  assert.deepEqual(assistant.player.raid.levels, {});
  now = Date.parse('2026-10-27T13:05:00Z');
  const evening = creator.spawn();
  giveUp(creator, evening);
  assert.equal(assistant.call('list').raids[0].raid.level, 1, 'fresh evening level');
  Object.assign(event, old);
  delete event.jp;
  delete event.family;
}
windowIdentity();

function restorePoints() {
  now = Date.parse('2026-10-31T06:55:00Z');
  const finder = character(1), guest = character(2);
  guest.call('notice');
  const id = finder.spawn();
  giveUp(finder, id);
  guest.call('start', { raidId: id });
  const part = { partsId: 2, hp: 0 };
  const sendPart = { parts: [part], getPoint: { lux: 41 } };
  assert.equal(guest.call('clear', sendPart).getLux, 41);
  now += 179999;
  assert.equal(finder.call('start', { raidId: id }).raid.parts[1].hp, 0);
  now++;
  assert.equal(guest.call('start', { raidId: id }).raid.parts[1].hp, 50);
  finder.call('clear', sendPart);
  assert.equal(guest.call('list').raids[0].raid.parts[1].hp, 50, 'old part does not affect a new recovery');
  now = Date.parse('2026-10-31T07:00:00Z');
  assert.equal(guest.call('clear', sendPart).getLux, 82, 'Pacific Saturday starts while playing');
  finder.call('start', { raidId: id });
  finder.call('clear', hit(0));
  assert.equal(guest.call('member', { raidId: id }).mvpUserId, 1);
  assert.equal(guest.player.raid.pending[0].mvpId, 0);
  assert.equal(guest.player.raid.pending[0].partAllId, 1);
  assert.equal(guest.player.lux, 123);
  assert.equal(finder.player.lux, 8000000041);
  assert.equal(finder.player.ap, 80);
  assert.equal(guest.player.ap, 80);
  claim(guest, 150);
  claim(finder, 180);
}
restorePoints();

function inactiveHelper() {
  const first = character(2), observer = character(1);
  observer.call('notice');
  const id = first.spawn();
  giveUp(first, id);
  giveUp(observer, id);
  first.call('start', { raidId: id });
  first.call('clear', hit(0));
  assert.equal(observer.call('reward').raidRewards.length, 0, 'zero-damage spectator has no victory');
  assert.equal(observer.player.kills, undefined);
  assert.equal(first.player.kills, 1);
  assert.equal(observer.call('member', { raidId: id }).discovererUserId, 2);
}
inactiveHelper();


const slotTwo = character(2);
slotTwo.player.left = true;
const privateId = slotTwo.spawn();
const local = slotTwo.call('member', { raidId: privateId });
assert.deepEqual([local.discovererUserId, local.mvpUserId, local.cooperators[0].user.userId], [2, 2, 2]);
assert.equal(slotTwo.call('start', { raidId: privateId }).discovererUserId, 2);
slotTwo.call('clear', hit(0));
assert.equal(slotTwo.call('member', { raidId: privateId }).discovererUserId, 2);

function reportOverkill() {
  const discoverer = character(1), aide = character(2);
  aide.call('notice');
  const raidId = discoverer.spawn();
  const enter = c => c.call('start', { raidId });
  const report = c => c.call('member', { raidId }).cooperators.map(p => p.damage);
  function clear(character, hp, damage) {
    return character.call('clear', { parts: [{ partsId: 1, hp, damage }], getPoint: { lux: 1 } });
  }
  enter(discoverer);
  clear(discoverer, 200, '2500');
  assert.deepEqual(report(discoverer), [2500]);
  enter(aide);
  clear(aide, 100, -100);
  assert.deepEqual(report(aide), [2500, 100]);
  enter(aide);
  clear(aide, 80);
  assert.deepEqual(report(discoverer), [2500, 120]);
  enter(aide);
  clear(aide, 0, 2633044);
  clear(aide, 0, 2633044);
  assert.deepEqual(report(aide), [2500, 2633164]);
  assert.equal(aide.call('member', { raidId }).mvpUserId, 1, 'the helper removed only 200 main HP');
  assert.equal(aide.player.raid.pending[0].mvpId, 0);
  assert.equal(aide.player.kills, 1);
  assert.equal(aide.player.lux, 6);
  claim(aide, 120);
}
reportOverkill();

function connectionBeforeRequest() {
  const finder = character(2), guest = character(1);
  guest.call('notice');
  const id = finder.spawn();
  const opening = { raidId: id, userKeybladeId: 7 };
  assert.equal(finder.call('start', opening).raid.useAp, 0);
  assert.equal(guest.call('list').raids.length, 0, 'the finder has not cleared yet');
  const restored = character(2, JSON.parse(JSON.stringify(finder.player)));
  const replay = restored.call('start', { ...opening, userKeybladeId: 2 });
  assert.equal(replay.raid.raidId, id, 'resume before the first help request');
  assert.equal(replay.startRaidData.userKeybladeId, 7);
  assert.equal(restored.player.ap, 100);
  assert.equal(restored.player.raid.boss.fights, 1);
  restored.call('clear', hit(770));
  assert.equal(guest.call('list').raids[0].raid.parts[0].hp, 770);
  assert.equal(guest.call('list').raids[0].raid.useAp, 10);
  assert.equal(restored.call('clear', hit(0)).getLux, 0);
  assert.equal(guest.call('list').raids[0].raid.parts[0].hp, 770);
}
connectionBeforeRequest();

function disconnectedAndExpired() {
  const finder = character(1), guest = character(2);
  const oldId = finder.spawn();
  finder.call('start', { raidId: oldId });
  now += 21 * 60000;
  const freshId = guest.spawn();
  giveUp(guest, freshId);
  const restored = character(1, JSON.parse(JSON.stringify(finder.player)));
  assert.equal(restored.call('start', { raidId: freshId }).raid.raidId, freshId);
  assert.equal(restored.player.ap, 90);
  restored.call('clear', hit(500));
  assert.equal(restored.call('clear', hit(0)).getLux, 0, 'orphan attempt cannot settle after a second battle');
  assert.equal(guest.call('list').selfRaid.raid.parts[0].hp, 500);
}
disconnectedAndExpired();

function staleDeck(result) {
  now += 3600000;
  const finder = character(1), guest = character(2);
  guest.call('notice');
  const raidId = finder.spawn(), request = { raidId, userKeybladeId: 2, supportUserId: 2 };
  giveUp(finder, raidId);
  assert.equal(guest.call('list').raids[0].raid.raidId, raidId);
  if (result === 'escaped') now += 21 * 60000;
  else {
    const winner = result === 'guest' ? guest : finder;
    winner.call('start', request);
    winner.call('clear', hit(0));
  }
  for (const c of [guest, finder]) {
    const original = JSON.stringify(c.player);
    const res = c.call('start', request);
    assert.equal(res.ret.sessionTO, true, result + ': leave the obsolete deck without a 122 retry loop');
    assert.equal(res.ret.isRetry, false);
    assert.equal(res.startRaidData.raidId, 0);
    assert.equal(res.discovererUserId, 0);
    assert.equal(res.raid.raidId, 0);
    assert.equal(res.raid.useAp, 0);
    assert.deepEqual(res.raid.parts, []);
    assert.deepEqual(res.supportUsers, []);
    assert.equal(JSON.stringify(c.player), original, 'no settlement or entry on stale start');
  }
  guest.player.left = true;
  const refused = guest.call('start', request);
  assert.equal(refused.ret.sessionTO, undefined);
  assert.equal(refused.discovererUserId, undefined);
  assert.equal(refused.raid, undefined);
}
staleDeck('escaped');
staleDeck('defeated');
staleDeck('guest');


function reapply() {
  const host = character(1), guest = character(2);
  guest.call('notice');
  const id = host.spawn();
  giveUp(host, id);
  assert.equal(guest.call('list').raids[0].raid.raidId, id);
  guest.player.left = true;
  assert.equal(guest.call('list').raids.length, 0);
  application++;
  guest.player.left = false;
  assert.equal(guest.call('list').raids.length, 0, 'approval alone cannot revive the stale invitation');
  host.call('start', { raidId: id });
  assert.equal(host.call('clear', hit(790)).reliefFlag, 1);
  assert.equal(host.call('list').raids[0].isRelief, 1, 'a fresh finder clear republishes the request');
  const list = guest.call('list').raids;
  assert.equal(list.length, 1);
  assert.equal(list[0].raid.raidId, id);
  assert.equal(list[0].raid.parts[0].hp, 790);
  const substitute = character(2);
  assert.equal(substitute.call('list').raids.length, 0);
  giveUp(host, id);
  assert.equal(substitute.call('list').raids.length, 0);
}
reapply();

// A defeated Party boss may have outstanding paid entries. The return to
// Quests must settle prior contributions even if the old app never clears.
function pendingOffline(slot) {
  const host = character(1), guest = character(2);
  guest.call('notice');
  const raidId = host.spawn();
  giveUp(host, raidId);
  const away = slot === 1 ? host : guest, winner = slot === 1 ? guest : host;
  if (slot === 2) {
    away.call('start', { raidId });
    away.call('clear', hit(900));
  }
  away.call('start', { raidId });
  winner.call('start', { raidId });
  const frozen = JSON.stringify(away.player);
  winner.call('clear', hit(0));
  const back = character(slot, JSON.parse(frozen));
  assert.equal(back.call('reward').raidRewards.length, 1, 'reconnect to Quests settles an eligible profile');
  assert.equal(back.player.kills, 1);
  assert.equal(back.player.ap, slot === 1 ? 90 : 80);
  assert.equal(back.call('reward').raidRewards.length, 0);
  const last = back.call('clear', hit(700));
  assert.equal(last.raidTimeStatus, 4, 'a delayed live client can still report personal progress');
  assert.equal(last.getLux, 8000000000);
  assert.equal(back.call('clear', hit(700)).getLux, 0);
  assert.equal(back.call('reward').raidRewards.length, 0);
  assert.equal(back.player.kills, 1);
}
pendingOffline(1);
pendingOffline(2);

function boundedJournal() {
  const a = character(1), b = character(2, { ap: 1000, lux: 0, titles: [] });
  b.call('notice');
  const held = a.spawn();
  giveUp(a, held);
  b.call('list');
  now += 21 * 60000;
  a.call('list');

  const won = [];
  for (let i = 0; i < 34; i++) {
    a.player.ap = 100;
    const raidId = a.spawn();
    giveUp(a, raidId);
    b.call('start', { raidId });
    b.call('clear', hit(0));
    won.push(raidId);
    assert.equal(a.call('reward').raidRewards.length, 1);
    if (!i) continue; // hold the first reward through a later win
    const result = b.call('reward');
    assert.equal(result.raidRewards.length, i === 1 ? 2 : 1);
    for (const { raidId } of result.raidRewards)
      assert.equal(b.call('member', { raidId }).cooperators.length, 2);
  }
  assert.equal(b.call('start', { raidId: held }).ret.sessionTO, true, 'old displayed deck can still exit');
  for (let i = 0; i < 10; i++) b.call('list');
  const savedRows = JSON.parse(require('node:fs').readFileSync(file, 'utf8')).raids;
  assert.ok([held, ...won].filter(id => savedRows[id]).length <= 2, 'paid, superseded history stays bounded');
  assert.equal(a.call('member', { raidId: won.at(-1) }).cooperators.length, 2);
  assert.equal(a.call('reward').raidRewards.length, 0);
  assert.equal(b.call('reward').raidRewards.length, 0);
}
boundedJournal();

function overlapThroughMember() {
  const finder = character(1), guest = character(2);
  guest.call('notice');
  const raidId = finder.spawn();
  giveUp(finder, raidId);
  for (const c of [finder, guest]) c.call('start', { raidId });
  const part = (hp, damage) => ({ parts: [{ partsId: 2, hp, damage }], getPoint: { lux: 0 } });
  finder.call('clear', part(0, 130));
  guest.call('clear', part(35, 65));
  assert.equal(guest.call('list').raids[0].raid.parts[1].hp, 0);
  assert.equal(guest.call('clear', part(35, 65)).getLux, 0);
  for (const c of [finder, guest]) {
    const totals = c.call('member', { raidId }).cooperators.map(p => p.damage);
    assert.deepEqual(totals, [130, 65], 'member preserves both weak-point observations');
  }
}
overlapThroughMember();


function overlappingSnapshots() {
  const progress = require('./raid-progress'), fight = require('./raid-fight');
  const run = (recovered, terminal) => {
    const row = { boss: { raidId: 88, parts: [{ partsId: 1, hp: 1000, maxHp: 1000, downAt: 0 },
      { partsId: 2, hp: 100, maxHp: 100, downAt: 0 }], endsAt: 2000000, fights: 1 },
      characters: {}, people: {} };
    function attempt(id, time) {
      const state = {};
      progress.enter({ id, key: String(id), user: () => ({ userId: id }) }, row, state, time);
      return state.attempt;
    }
    const first = attempt(1, 15), peer = attempt(2, 16);
    const partsId = terminal ? 1 : 2;
    const time = recovered ? fight.DOWN_MS + 22 : 22;
    progress.finish(row, 1, first, [{ partsId, hp: 0, damage: 1500 }], 20);
    if (recovered) attempt(1, time);
    progress.finish(row, 2, peer, [{ partsId, hp: 0, damage: 129 }], time);
    assert.equal(row.people[2].damage, 129);
    assert.equal(row.people[2].main || 0, 0);
    if (terminal) assert.equal(row.mvp, 1);
    else {
      assert.equal(row.boss.parts[1].hp, recovered ? 50 : 0);
      assert.equal(row.people[2].applied || 0, 0);
    }
  };
  run(false, false);
  run(true, false);
  run(false, true);
}
overlappingSnapshots();

function membershipAfterReload() {
  const finder = character(1), guest = character(2);
  guest.call('notice');
  const request = finder.spawn();
  giveUp(finder, request);
  const saved = [finder, guest].map(c => JSON.parse(JSON.stringify(c.player)));
  generationTag = 'new';
  hostRun = 'restarted';
  application++;
  const leader = character(1, saved[0]);
  assert.equal(leader.call('list').raids[0].isRelief, 1, 'a renewed pair sees the owner flag before the helper refreshes');
  assert.equal(character(2, saved[1]).call('list').raids[0].raid.raidId, request);
}
membershipAfterReload();


function expiryPair() {
  const finder = character(2), aide = character(1);
  finder.player.demos = { '0007': { escape: true } };
  aide.call('notice');
  const raidId = finder.spawn();
  giveUp(finder, raidId);
  assert.equal(finder.player.raid.boss.hasEscapeDemo, true);
  return { finder, aide, raidId };
}

function timedList(victory) {
  const { finder, aide, raidId } = expiryPair();
  const request = { raidId };
  assert.equal(aide.call('start', request).raid.useAp, 10);
  now += 21 * 60000;
  const c = character(2, JSON.parse(JSON.stringify(finder.player)));
  c.call('notice');
  assert.equal(c.call('reward').raidRewards.length, 0);
  for (let repeat = 0; repeat < 2; repeat++) {
    const list = c.call('list');
    assert.equal(list.selfRaid.raidStatus, 0, 'no escape while a paid attempt can still win');
    assert.equal(list.raids.length, 0);
  }
  assert.equal(c.call('start', request).raid.raidId, 0);
  assert.equal(c.player.ap, 100);
  const out = aide.call('clear', hit(victory ? 0 : 500));
  assert.equal(out.raidTimeStatus, victory ? 3 : 2);
  assert.equal(c.call('list').selfRaid.raidStatus, victory ? 0 : 2);
  assert.equal(c.call('list').selfRaid.raidStatus, 0);
  assert.equal(c.call('reward').raidRewards.length, Number(victory));
  assert.equal(c.call('reward').raidRewards.length, 0);
  assert.equal(c.player.kills || 0, Number(victory));
  assert.equal(aide.player.ap, 90);
}
timedList(true);
timedList(false);

// A real escape still has one ordinary demo if the boss model provides it.
{
  const { finder } = expiryPair();
  now += 21 * 60000;
  assert.equal(finder.call('list').selfRaid.raidStatus, 2);
  assert.equal(finder.call('list').selfRaid.raidStatus, 0);
  assert.equal(finder.call('reward').raidRewards.length, 0);
}

function overlappingExpiry(firstIsFinder, win) {
  const { finder, aide, raidId } = expiryPair();
  const first = firstIsFinder ? finder : aide, second = firstIsFinder ? aide : finder;
  for (const who of [first, second]) who.call('start', { raidId });
  now += 21 * 60000;
  const ended = first.call('clear', hit(800));
  assert.equal(ended.raidTimeStatus, 1, 'retreat while a peer can still win');
  assert.equal(ended.reliefFlag, 0);
  assert.equal(finder.call('list').selfRaid.raidStatus, 0);
  const done = second.call('clear', hit(win ? 0 : 900));
  assert.equal(done.raidTimeStatus, win ? 3 : 2);
  assert.equal(finder.call('list').selfRaid.raidStatus, win ? 0 : 2);
  for (const actor of [first, second]) {
    assert.equal(actor.call('reward').raidRewards.length, Number(win));
    assert.equal(actor.call('clear', hit(0)).getLux, 0);
    assert.equal(actor.call('reward').raidRewards.length, 0);
    assert.equal(actor.player.kills || 0, Number(win));
  }
}
overlappingExpiry(true, true);
overlappingExpiry(false, true);
overlappingExpiry(true, false);
function replaceClosedRequest(abandon) {
  const { finder, aide, raidId } = expiryPair();
  aide.call('start', { raidId });
  now += 21 * 60000;
  finder.call('list');
  const next = finder.spawn();
  assert.notEqual(next, raidId, 'the helper can never block a new finder quest indefinitely');
  giveUp(finder, next);
  if (abandon) {
    assert.equal(aide.call('start', { raidId: next }).raid.raidId, next);
    aide.call('clear', hit(800));
    assert.equal(finder.call('list').selfRaid.raid.parts[0].hp, 800);
    assert.equal(finder.call('reward').raidRewards.length, 0);
    assert.equal(finder.player.kills, undefined);
    return;
  }
  aide.call('clear', hit(0));
  assert.equal(finder.call('reward').raidRewards[0].raidId, raidId);
  assert.equal(finder.call('list').selfRaid.raid.raidId, next);
  assert.equal(finder.call('list').selfRaid.raid.parts[0].hp, 1000);
  assert.equal(finder.player.raid.levels[event.key], 2);
  assert.equal(aide.call('clear', hit(0)).getLux, 0);
  assert.equal(finder.call('reward').raidRewards.length, 0);
  assert.equal(finder.player.kills, 1);
  aide.call('start', { raidId: next });
  aide.call('clear', hit(0));
  assert.equal(finder.call('reward').raidRewards[0].raidId, next);
  assert.equal(finder.player.kills, 2);
  assert.equal(finder.player.raid.levels[event.key], 3, 'two distinct victories advance twice');
}
replaceClosedRequest(true);
replaceClosedRequest(false);

function latePriorDay() {
  event.open = 'daily';
  now = Date.parse('2026-10-28T06:55:00Z');
  const { finder, aide, raidId } = expiryPair();
  aide.call('start', { raidId });
  now += 21 * 60000;
  const today = finder.spawn();
  const occurrence = finder.player.raid.boss.occ;
  assert.notEqual(today, raidId);
  finder.call('start', { raidId: today });
  finder.call('clear', hit(0));
  assert.equal(finder.player.raid.levels[event.key], 2);
  aide.call('clear', hit(0));
  finder.call('reward');
  assert.equal(finder.player.kills, 2);
  assert.equal(finder.player.raid.levelOcc[event.key], occurrence, 'late victory preserves the newer day counter');
  finder.spawn();
  assert.equal(finder.player.raid.boss.level, 2);
  delete event.open;
}
latePriorDay();

function finishUnpublishedReplacement(collectBeforeClear) {
  const { finder, aide, raidId } = expiryPair();
  aide.call('start', { raidId });
  now += 21 * 60000;
  const next = finder.spawn();
  assert.equal(finder.call('start', { raidId: next }).raid.useAp, 0);
  aide.call('clear', hit(0));
  if (collectBeforeClear) assert.equal(finder.call('reward').raidRewards[0].raidId, raidId);
  finder.call('clear', hit(0));
  const rewards = finder.call('reward').raidRewards;
  assert.equal(rewards.length, collectBeforeClear ? 1 : 2);
  assert.equal(finder.player.kills, 2);
  assert.equal(finder.player.raid.levels[event.key], 3, 'initial finder victory still advances the shared counter');
  assert.equal(finder.call('reward').raidRewards.length, 0);
}
finishUnpublishedReplacement(true);
finishUnpublishedReplacement(false);
