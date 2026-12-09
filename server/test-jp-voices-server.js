// Optional Japanese voices, server side (docs/superpowers/specs/2026-12-09-jp-voices-option-design.md): KHUX_JP_VOICES=1 serves the
// voiced burst rows on their JP copy; the master revision rises (never falls) once per session whose option differs from the last.
//   node server/test-jp-voices-server.js   (KHUX_SAVE is a temporary file)
'use strict';
const os = require('os');
const path = require('path');
const assert = require('assert');
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-jpvoices-${process.pid}.json`);
process.env.KHUX_JP_VOICES = '1';
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const info = require('./routes-info-album');
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

run('served_burst_on', () => {
  const row = quiet(() => t.servedMasterRows('burst', Date.now())).find((r) => r.burstId === 3002060);
  assert.strictEqual(row && row.motionId, 31226, JSON.stringify(row && row.motionId));
});
run('revision_rises_on_toggle', () => {
  const p = t.player;
  delete p.jpVoiceSig; delete p.jpVoiceRev;
  t.jpVoiceSession(false);
  assert.strictEqual(p.jpVoiceRev || 0, 0, 'old save, option off: no change');
  t.jpVoiceSession(true);
  assert.strictEqual(p.jpVoiceRev, 1);
  t.jpVoiceSession(true);
  assert.strictEqual(p.jpVoiceRev, 1, 'same option: no change');
  const before = quiet(() => t.masterRevisionNow());
  t.jpVoiceSession(false);
  assert.strictEqual(p.jpVoiceRev, 2);
  assert.strictEqual(quiet(() => t.masterRevisionNow()), before + 1);
});
run('notice_line', () => {
  const d = info.NOTICES.find((n) => n.title === 'Differences in detail');
  assert.ok(d.body.some((l) => /Japanese voice lines/.test(l) && /\{not original\}/.test(l)), 'Differences line');
});
console.log(failed ? `${failed} FAIL` : 'all ok');
process.exitCode = failed ? 1 : 0;
