// I-477 (okami, 23-12): the avatar parts among the Coliseum ranking prizes (reward type 19: June 2016 .. November 2017) were lost when
// collected from the Presents: grantItem knew type 20 only. Now 19 and 23 are parts too (as on the boards), and a save that already
// lost some gets them back once, in the Presents.
//   node server/test-coliseum-part-prizes.js
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

if (!fs.existsSync(path.join(__dirname, 'master_data', 'rankingReward.json'))) { console.log('skipped: no master_data'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-colparts-'));
const save = path.join(dir, 'player.json');
// June 2016 (1000): every bracket paid, one part owned, one still in the Presents of July (1100); August (1200): only the lowest bracket
// (no part in it); 1300 never ranked
fs.writeFileSync(save, JSON.stringify({ created: '2026-12-01T00:00:00Z', name: 'T', medals: [], medalMapVersion: 3, legacyDropMedals: 1, avatarParts: [40014],
  presentLastId: 7, presents: [{ userPresentId: 7, resourceType: 19, resourceId: 40047, number: 1, limitDatetime: 1, created: 1, comment: 'x' }],
  colosseum: { seasons: { 1000: { last: 302, open: 303, coins: 0, ranked: { best: 302, paidIndex: 7 } }, 1100: { last: 302, open: 303, coins: 0, ranked: { best: 302, paidIndex: 7 } },
    1200: { last: 64, open: 65, coins: 0, ranked: { best: 64, paidIndex: 0 } }, 1300: { last: 3, open: 4, coins: 0 } } } }));
process.env.KHUX_SAVE = save;
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
const p = t.player;
const call = (fn, ...a) => { let b = null; fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a); return b; };
const back = p.presents.filter((x) => x.userPresentId !== 7).map((x) => [x.resourceType, x.resourceId, x.comment]);
const saved = JSON.parse(fs.readFileSync(save, 'utf8'));
call(t.respondPresentReceive, { receivePresentIds: p.presents.map((x) => x.userPresentId) });
const owned = [...p.avatarParts].sort((a, b) => a - b), left = p.presents.length;
t.grantItem(23, 101203, 1);
t.returnLostPartPrizes();
const again = p.presents.length;
console.log = log;

assert.deepStrictEqual(back.sort((a, b) => a[1] - b[1]), [[19, 41014, 'Coliseum June 2016: lost prize'], [19, 41047, 'Coliseum July 2016: lost prize']], 'only the parts neither owned nor waiting');
assert.strictEqual(saved.presents.length, 3, 'written to the save');
assert.deepStrictEqual(owned, [40014, 40047, 41014, 41047], 'type 19 collected = part owned');
assert.strictEqual(left, 0);
assert.ok(p.avatarParts.includes(101203), 'type 23 too');
assert.strictEqual(again, 0, 'once');
fs.rmSync(dir, { recursive: true, force: true });
console.log('OK: Coliseum avatar part prizes');
