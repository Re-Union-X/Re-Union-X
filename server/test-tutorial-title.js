// I-443: the end of the tutorial brings the game back to the title once. The session that creates the player never
// asks /pvp/keyblade (every later login does), so a new game had no PvP Keyblade list until the app was opened again,
// and the first Evolve (which checks the cost of every deck, PvP ones included) closed the game.
// After the PUT that finishes the tutorial every answer declares a newer master revision: closing «Bon Voyage!» the client
// shows its own «Game data has been updated. You will be returned to the title screen.». The login clears it.
//   node server/test-tutorial-title.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-tutorial-title-${process.pid}.json`);
delete process.env.KHUX_TUTORIAL_FINISHED;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const status = (req) => {
  let body = null;
  quiet(() => t.respondTutorialStatus({ writeHead() {}, end(b) { body = JSON.parse(b.toString('utf8')); } }, req));
  return body;
};

try {
  quiet(() => t.startSession());
  const rev = t.sessionRevision();
  const dat = (req) => { const r = status(req).ret; assert.strictEqual(r.versionDat, r.commonVersionDat); return r.versionDat; };
  for (const phase of [50, 100, 210, 600, 700]) assert.strictEqual(dat({ phase }), rev, `phase ${phase}: the tutorial goes on`);
  assert.strictEqual(dat({ phase: 1000, isFinished: 1 }), rev + 1, 'the tutorial ends: newer revision declared');
  assert.strictEqual(dat({ phase: 995 }), rev + 1, 'kept until the next login (the client sends 995 after Quest 7)');
  assert.strictEqual(t.sessionRevision(), rev, 'the master served does not change');
  quiet(() => t.startSession());
  assert.strictEqual(dat(null), rev, 'login: the real revision, nothing to download again');
  assert.strictEqual(dat({ popupFlag: 1 }), rev, 'a player past the tutorial is never sent back');
  assert.strictEqual(dat({ phase: 995 }), rev, 'nor by the 995 step');
  log('OK: end of the tutorial -> title once');
} finally {
  fs.rmSync(process.env.KHUX_SAVE, { force: true });
}
