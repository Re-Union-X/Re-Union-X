// I-440 (bug report 22-12): four original drop rows (900007 / 900030 / 900050 / 900067: Quests 186, 335, 388, 133) name a Medal no
// table we have holds (80073, 80303, 80503, 80673), at 50%. The player got a blank Medal («No. 0»), and selling or using it closed
// the game. Such a prize is never rolled nor granted, and a save that already holds one loses it at start.
//   node server/test-missing-drop-medals.js
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-missingdrop-'));
fs.writeFileSync(path.join(dir, 'medal.json'), JSON.stringify([90013, 90023, 90015, 11021].map((medalId) => ({ medalId, name: 'm', rare: 3 }))));
fs.writeFileSync(path.join(dir, 'reward.json'), JSON.stringify([
  { rewardId: 900007, validReward: 1, type: [3, 3, 3, 3], id: [90013, 90023, 80073, 90015], num: [1, 1, 1, 1], odds: [10000, 6115, 5000, 1000] },
]));
const save = path.join(dir, 'player.json');
fs.writeFileSync(save, JSON.stringify({ created: '2026-12-01T00:00:00Z', medalMapVersion: 3, legacyDropMedals: 1,
  medals: [{ userMedalId: 101, medalId: 11021 }, { userMedalId: 102, medalId: 80673 }, { userMedalId: 103, medalId: 80073 }, { userMedalId: 104, medalId: 77777 }],
  medalState: { 102: { exp: 5 }, 101: { exp: 7 } }, medalLocks: { 103: 1 },
  deck: [101, 102, 0], keybladeDecks: { 2: [103, 101] }, keybladeDeckSets: { 1: { active: 2, 2: [102, 101] } } }));
process.env.KHUX_MASTER_DIR = dir;
process.env.KHUX_SAVE = save;
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
const p = t.player;
const ids = () => p.medals.map((m) => m.medalId);
const atStart = ids(), stateAtStart = { ...p.medalState }, locksAtStart = { ...p.medalLocks };
const decks = JSON.stringify([p.deck, p.keybladeDecks, p.keybladeDeckSets]);
const enemy = t.enemyDropTypes(900007), chest = t.chestDropTypes(900007);
t.grantItem(3, 80073, 1);
const afterMissing = ids().length;
t.grantItem(3, 90013, 1);
console.log = log;

assert.deepStrictEqual(atStart, [11021, 77777], 'only the four known ids leave the save');
assert.deepStrictEqual(stateAtStart, { 101: { exp: 7 } });
assert.deepStrictEqual(locksAtStart, {});
assert.deepStrictEqual(JSON.parse(decks), [[101, 0, 0], { 2: [0, 101] }, { 1: { active: 2, 2: [0, 101] } }], 'their slots are empty');
assert.deepStrictEqual(JSON.parse(fs.readFileSync(save, 'utf8')).medals.length, 2, 'written to the save');
assert.deepStrictEqual(enemy, [3, 3, 0, 3], 'enemy: the missing Medal is no prize, the others keep their position');
assert.deepStrictEqual(chest, [3, 3, 0, 3], 'chest: the same');
assert.strictEqual(afterMissing, 2, 'a Medal outside the table is not granted');
assert.deepStrictEqual(ids(), [11021, 77777, 90013], 'an existing one is');
fs.rmSync(dir, { recursive: true, force: true });
console.log('OK: missing drop medals');
