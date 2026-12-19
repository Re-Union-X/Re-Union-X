// I-329: the Spirit (pet, KHUX_PET=1) unlocks after Story Quest 14 «The Mine Pt. 2», as in the original, not for every new
// player. isPet (userDetail) follows the Story at once, so the /stage/clear of Quest 14 already carries isPet 1 (user 29-11: before,
// the Spirit showed only after a relogin). The client builds its pet from /pet/profile: in the startup chain when isPet is 1, and
// later by itself when isPet is 1 and it has no pet yet (pre-battle deck / Equipment, FUN_008f1468 of the WW 4.3.1 client). The
// pet data the client copies into its pet without checking it (petSubslots of 237, petSubslot, 6th slot, steal) wait for that
// own /pet/profile, so they never reach a client with no pet (I-005 crash).
// node server/test-pet-unlock.js [master folder]
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-petunlock-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
process.env.KHUX_PET = '1';
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const stages = JSON.parse(fs.readFileSync(path.join(MASTER, 'stage.json'), 'utf8'));
const quest = (n) => stages.find((s) => s.id === n && s.stageKind === 1).stageId;
const p = t.player;
const off = () => {
  assert.strictEqual(t.userDetailData().isPet, 0, 'isPet 0');
  assert.strictEqual(t.petSubslotNow().magnification, 0, 'petSubslot placeholder');
  assert.strictEqual(t.stealMultiplier(), 0, 'no steal');
};

// new player: no Spirit on the home square either (owner 19-12)
quiet(() => t.startSession());
off();
const members = () => { let b = null; quiet(() => t.respondPetCoordMembers({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } })); return b.userDataList; };
assert.deepStrictEqual(members(), [], 'new player: no pet on the home square');
// Quest 13 cleared: still locked
p.created = true; p.stageScores = { [quest(13)]: 1 };
quiet(() => t.startSession());
off();
// Quest 14 cleared in this session: the /stage/clear response already says isPet 1 (the Home shows the Spirit at once)
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
p.currentStageId = quest(14); p.stageInProgress = true;
const b = call(t.respondStageClear, { getPoint: { exp: 0, money: 0, lux: 0 }, getTreasures: [], getEnemyDropItems: [], clearMissionIds: [], burst: 0 });
assert.ok(quest(14) in p.stageScores, 'Quest 14 recorded as cleared');
assert.strictEqual(b?.userData?.userDetail?.isPet, 1, 'Quest 14 clear response: isPet 1');
// ... but the client has not built its pet yet: no pet data it would copy into a missing pet
assert.strictEqual(t.petSubslotNow().magnification, 0, 'petSubslot placeholder before /pet/profile');
assert.strictEqual(t.stealMultiplier(), 0, 'no steal before /pet/profile');
// another player's pet profile (support, userId) does not build our pet
quiet(() => t.notePetProfile({ userId: 12345 }));
assert.strictEqual(t.petSubslotNow().magnification, 0, 'support pet profile: still the placeholder');
// the client asks its own /pet/profile (no userId): from now on the pet data is sent
quiet(() => t.notePetProfile({}));
assert.ok(t.petSubslotNow().magnification > 0, 'own /pet/profile served: real petSubslot');
assert.strictEqual(t.userDetailData().isPet, 1, 'isPet stays 1');
quiet(() => t.startSession());
assert.strictEqual(t.userDetailData().isPet, 1, 'next login after Quest 14: isPet 1');
assert.strictEqual(members()[0]?.pet?.userPetCoordinate?.myCoordinateNo, 1, 'after Quest 14: the Spirit stands on the home square');
assert.ok(t.petSubslotNow().magnification > 0, 'next login: the startup chain builds the pet');
// a locked player asking /pet/profile (it never does) gets no pet data
p.stageScores = { [quest(13)]: 1 };
quiet(() => t.startSession());
quiet(() => t.notePetProfile({}));
off();
// a save far past Quest 14 keeps it
p.stageScores = { [quest(200)]: 1 };
quiet(() => t.startSession());
assert.strictEqual(t.userDetailData().isPet, 1, 'save past Quest 14 keeps the pet');
try { fs.unlinkSync(SAVE); } catch { /* not written */ }
console.log('test-pet-unlock: OK');
