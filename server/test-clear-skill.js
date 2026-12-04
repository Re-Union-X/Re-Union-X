// First-clear medals carry their skill (bench 04-12): story quest 120 «Killing Time Pt. 6» pays a 3★ Scrooge with Attack Boost I
// LV 10 (stage row clearGetAssignSkillId / clearGetAssignSkillLv), as the original. The server paid the medal without the skill.
//   node server/test-clear-skill.js [master folder]   (KHUX_SAVE is a temporary file)
'use strict';
const os = require('os');
const path = require('path');
const assert = require('assert');

process.env.KHUX_MASTER_DIR = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-clearskill-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

run('story_first_clear_medal_has_its_skill', () => {
  const p = t.player;
  p.medals = []; p.medalSkills = {};
  const stage = { validClearGetItem: 3, clearGetItemType: [2, 4, 3], clearGetItemId: [0, 0, 90123], clearGetItemNum: [150, 10000, 1],
    clearGetAssignSkillType: [1, 1, 3], clearGetAssignSkillId: [0, 0, 1100], clearGetAssignSkillLv: [1, 1, 10] };
  quiet(() => t.grantClearItems(stage));
  const m = p.medals.find((x) => x.medalId === 90123);
  assert.ok(m, 'Scrooge paid');
  const s = (p.medalSkills || {})[m.userMedalId];
  assert.ok(s, 'the medal has a skill');
  assert.strictEqual(s.skillId, 1100);
  assert.strictEqual(s.level, 10);
});

run('medal_without_skill_stays_without', () => {
  const p = t.player;
  p.medals = []; p.medalSkills = {};
  quiet(() => t.grantClearItems({ validClearGetItem: 1, clearGetItemType: [3], clearGetItemId: [90123], clearGetItemNum: [1],
    clearGetAssignSkillType: [1], clearGetAssignSkillId: [0], clearGetAssignSkillLv: [1] }));
  assert.strictEqual(p.medals.length, 1);
  assert.deepStrictEqual(p.medalSkills, {});
});

if (failed) { console.log(`test-clear-skill: ${failed} FAIL`); process.exit(1); }
console.log('test-clear-skill: OK');
