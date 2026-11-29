// Spirit tutorial pages (user 29-11): the one-page popups 52 (Spirit slot unlocked), 53 (Spirit dialog), 54 (Spirit
// Home entry) and 63 (Spirit Training) are gated by bit (tutorialMisc row - 1) of popupFlag: rows 24, 25, 26, 27, 34
// -> bits 23, 24, 25, 26, 33. After the tutorial GET /tutorial/status answers POPUP_ALL_SEEN (2^53 - 1), so they
// never show. With SPIRIT_TUTORIAL_ENABLED the five bits follow the player's own popupFlag (set by the client's PUT
// when a page is closed); everything else stays «seen». Disabled (default until the rebuilt English pictures are
// approved): the answer is unchanged.   node server/test-spirit-tutorial.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-spirit-tutorial-${process.pid}.json`);
delete process.env.KHUX_POPUP_FLAG;
delete process.env.KHUX_TUTORIAL_FINISHED;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));

const ALL = 2 ** 53 - 1;
const SPIRIT_BITS = [23, 24, 25, 26, 33];
const SPIRIT = SPIRIT_BITS.reduce((m, b) => m | (1n << BigInt(b)), 0n);
const status = (req) => {
  let body = null;
  quiet(() => t.respondTutorialStatus({ writeHead() {}, end(b) { body = JSON.parse(b.toString('utf8')); } }, req));
  return body;
};
const seen = (flag, bit) => (BigInt(flag) >> BigInt(bit)) & 1n;

try {
  t.player.tutorialPhase = 995;
  t.player.popupFlag = 0;

  // disabled: unchanged output, every page «seen»
  assert.strictEqual(t.SPIRIT_TUTORIAL_ENABLED, true, 'enabled: the user approved the rebuilt pictures 29-11');
  t.setSpiritTutorial(false);
  assert.strictEqual(status(null).popupFlag, ALL, 'disabled: popupFlag is POPUP_ALL_SEEN');
  assert.strictEqual(status({ popupFlag: 1 << 23 }).popupFlag, ALL, 'disabled: a PUT does not change the answer');

  // enabled: the five Spirit bits are clear until the player closes the page
  t.player.popupFlag = 0;
  t.setSpiritTutorial(true);
  let f = status(null).popupFlag;
  assert.ok(Number.isSafeInteger(f), 'popupFlag stays an exact JSON integer');
  assert.strictEqual(BigInt(f), BigInt(ALL) & ~SPIRIT, 'enabled: ALL minus the Spirit bits');
  for (const b of SPIRIT_BITS) assert.strictEqual(seen(f, b), 0n, `bit ${b} clear before the page is seen`);
  assert.strictEqual(seen(f, 22), 1n, 'other pages stay seen (bit 22)');
  assert.strictEqual(seen(f, 34), 1n, 'other pages stay seen (bit 34)');

  // the client closes page 52 (bit 23): PUT with the flag it holds (the served one | the new bit)
  f = status({ popupFlag: Number((BigInt(ALL) & ~SPIRIT) | (1n << 23n)) }).popupFlag;
  assert.strictEqual(seen(f, 23), 1n, 'bit 23 set after the page is closed');
  for (const b of [24, 25, 26, 33]) assert.strictEqual(seen(f, b), 0n, `bit ${b} still clear`);
  // only the bit alone (older clients send just the closed page)
  f = status({ popupFlag: 2 ** 33 }).popupFlag;
  assert.strictEqual(seen(f, 33), 1n, 'bit 33 set after page 63 is closed');

  // re-login: a fresh GET keeps the seen bits (saved in the player file)
  const saved = JSON.parse(fs.readFileSync(process.env.KHUX_SAVE, 'utf8'));
  assert.strictEqual(seen(saved.popupFlag, 23), 1n, 'bit 23 saved');
  t.player.popupFlag = saved.popupFlag;
  f = status(null).popupFlag;
  assert.strictEqual(seen(f, 23), 1n, 're-login: bit 23 stays set');
  assert.strictEqual(seen(f, 33), 1n, 're-login: bit 33 stays set');
  for (const b of [24, 25, 26]) assert.strictEqual(seen(f, b), 0n, `re-login: bit ${b} still clear`);

  // before the end of the tutorial the player's own flag is sent as before
  t.player.tutorialPhase = 50;
  t.player.popupFlag = 5;
  assert.strictEqual(status(null).popupFlag, 5, 'tutorial not finished: player flag unchanged');
} finally {
  try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* not written */ }
}
console.log('test-spirit-tutorial: OK');
