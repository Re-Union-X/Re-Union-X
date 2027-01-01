// I-588: constants that follow the open High Score Challenge (era-rules.js, server.js startSession).
//   node server/test-era-rules.js
'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path');
const SAVE = path.join(os.tmpdir(), `khux-test-era-rules-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_SAVE = SAVE;
delete process.env.KHUX_REAL_NOW;
delete process.env.KHUX_SERVER_TIME;
const assert = require('assert');
const era = require('./era-rules');
const log = console.log; const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };

// 1. kill bonus: the kept challenge decides, else the one of the Story week; no challenge = the table as it is
{
  const old = { start: '2016-07-08', kept: false }, late = { start: '2019-03-01', kept: false };
  assert.strictEqual(era.earlyKillBonus([old]), true);
  assert.strictEqual(era.earlyKillBonus([late]), false);
  assert.strictEqual(era.earlyKillBonus([]), false);
  assert.strictEqual(era.earlyKillBonus([old, { ...late, kept: true }]), false);
  assert.strictEqual(era.earlyKillBonus([{ ...old, kept: true }, late]), true);
  assert.strictEqual(era.earlyKillBonus([{ start: '2018-10-05' }]), true, 'Zack B paid the full 40 %');
  assert.strictEqual(era.earlyKillBonus([{ start: '2018-11-02' }]), false, 'Timeless River Sora paid 10 %');
  const t = [{ battleMiscId: 130, value: 4000 }, { battleMiscId: 131, value: 100000 }, { battleMiscId: 132, value: 4000000 }];
  assert.deepStrictEqual(era.battleMiscRows(t).map((r) => r.value), [4000, 1000, 20000]);
  assert.strictEqual(t[1].value, 100000);
}
// 2. the real server: what the client downloads and the revision
const { _test: t } = quiet(() => require('./server'));
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
const p = t.player;
const clear = (last) => { p.stageScores = {}; for (const r of t.masterRows('stage')) if (r.stageKind === 1 && r.id >= 1 && r.id <= last) p.stageScores[r.stageId] = 1; if (p.gacha) delete p.gacha.rot; };
const login = () => { quiet(() => t.startSession()); return p.sessionRevision; };
const served = (name) => quiet(() => t.servedMasterRows(name, t.sessionRealMs()));
const misc = (id) => served('battleMisc').find((r) => r.battleMiscId === id).value;
clear(979); login();
const entries = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'events.json'), 'utf8')).entries;
const keep = (id) => assert.strictEqual(quiet(() => t.eventRoutes().keep(id)).code, 200);
keep(22930); // the first High Score Challenge, July 2016
const r2 = login();
assert.strictEqual(login(), r2, 'same rule, same revision');
assert.deepStrictEqual([misc(130), misc(131), misc(132)], [4000, 1000, 20000]);
const late = t.masterRows('evStage').filter((r) => r.eventCategory === 4).map((r) => r.eventStageId)
  .find((id) => { const e = entries.find((x) => x.evStageId === id && x.available); return e && e.start >= '2018-11-02'; });
keep(late);
const r3 = login();
assert.deepStrictEqual([misc(131), misc(132)], [100000, 4000000]);
assert(r3 > r2, 'never lower');
const body = quiet(() => t.masterBody('battleMisc')).toString('utf8');
keep(22930); login();
assert.notStrictEqual(quiet(() => t.masterBody('battleMisc')).toString('utf8'), body, 'the cached file follows');
try { fs.unlinkSync(SAVE); } catch { /* gone */ }
console.log('test-era-rules: OK');
