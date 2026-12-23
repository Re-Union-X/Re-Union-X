// I-483: «Max Out Gauge» stopped at 18 of 20 (bug report 23-12): the maximum the game shows also counts the «Max Gauges +N» traits
// of the Medal in the 6th slot (Spirit) of the active deck. Runs on the real server functions, without a client:
//   node server/test-full-gauge-spirit.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.KHUX_PET = '1';
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-gauge6-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const p = t.player, k = quiet(() => t.ownedKeyblades())[0], kb = k.userKeybladeId;
const full = () => quiet(() => t.kbEvo().fullGauge(k)) / 10000;
const medalId = JSON.parse(fs.readFileSync(path.join(process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data'), 'medal.json'), 'utf8')).find((r) => r.type === 1 && r.rare === 6).medalId;
p.sessionPet = 1; // the client has its Spirit (server.js petOn)
p.medals = [701, 702].map((id) => ({ userMedalId: id, medalId, level: 1, getDatetime: t.realNow() }));
p.deck = [701, 0, 0, 0, 0];
p.medalTraits = { 701: [{ shuffleSkillId: 1 }], 702: [{ shuffleSkillId: 1020 }] }; // Trait +2, Special Trait +2
p.petBaseSlots = {};
const base = full();
p.petBaseSlots = { [kb]: 702 };
assert.strictEqual(full(), base + 2, 'the 6th slot Medal adds its gauges');
p.petBaseSlots = { [kb]: 999 };
assert.strictEqual(full(), base, 'a Medal no longer owned does not count');
p.petBaseSlots = { [2000000 + kb]: 702 };
assert.strictEqual(full(), base, 'the 6th slot of another deck does not count');
p.sessionPet = 0; p.petBaseSlots = { [kb]: 702 };
assert.strictEqual(full(), base, 'no Spirit yet, no 6th slot');
try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* none */ }
log('OK test-full-gauge-spirit', base, '->', base + 2);
