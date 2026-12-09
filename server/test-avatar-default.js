// I-388 follow-up (user 09-12, phone): a created save without avatar data (the first ENDGAME start save, made without the
// tutorial's avatar editor) showed no player model on the home screen. At start the server gives such a save the base avatar
// of the tutorial (the one of the bench saves made through it); a save still in the tutorial (not created) is not touched.
//   node server/test-avatar-default.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SAVE = path.join(os.tmpdir(), `khux-test-avatar-${process.pid}.json`);
fs.writeFileSync(SAVE, JSON.stringify({ name: 'Player', created: Date.now(), gender: 0, avatar: null, medals: [] }));
process.env.KHUX_SAVE = SAVE;
const log = console.log;
console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
run('base_avatar_given', () => {
  const a = t.player.avatar;
  assert.ok(a && a.gender === 1 && a.bodyPartsId === 1 && a.hairPartsId === 40001 && a.facePartsId === 20001, JSON.stringify(a));
  assert.strictEqual(t.player.gender, 1);
});
try { fs.unlinkSync(SAVE); } catch { /* gone */ }
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
