// I-407 (tester 08-12, «Here Comes Santa Sora»): a save holding medals of the 2016 drop rows (23115 / 23116 Christmas Sora,
// 22135 Flowbermeow, 21315 Meowjesty, not in our master) moves them to our ids once at start (legacyDropMedals 1); an id of our
// master is never touched.
//   node server/test-legacy-drop-medals.js
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-legacydrop-'));
fs.writeFileSync(path.join(dir, 'medal.json'), JSON.stringify([300751, 310753, 310703, 300721, 11021].map((medalId) => ({ medalId, name: 'm', rare: 5 }))));
const save = path.join(dir, 'player.json');
fs.writeFileSync(save, JSON.stringify({ created: '2026-12-01T00:00:00Z', medalMapVersion: 3,
  medals: [{ userMedalId: 1, medalId: 23115 }, { userMedalId: 2, medalId: 23116 }, { userMedalId: 3, medalId: 11021 }, { userMedalId: 4, medalId: 22135 }],
  medalState: { 2: { medalId: 23116 } }, presents: [{ resourceType: 3, resourceId: 21315 }, { resourceType: 5, resourceId: 23115 }] }));
process.env.KHUX_MASTER_DIR = dir;
process.env.KHUX_SAVE = save;
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
const p = t.player;
assert.deepStrictEqual(p.medals.map((m) => m.medalId), [300751, 310753, 11021, 310703]);
assert.strictEqual(p.medalState[2].medalId, 310753);
assert.deepStrictEqual(p.presents.map((x) => x.resourceId), [300721, 23115], 'only medal presents move');
assert.strictEqual(p.legacyDropMedals, 1);
const saved = JSON.parse(fs.readFileSync(save, 'utf8'));
assert.strictEqual(saved.medals[0].medalId, 300751, 'written to the save');
fs.rmSync(dir, { recursive: true, force: true });
console.log('OK: legacy drop medals');
