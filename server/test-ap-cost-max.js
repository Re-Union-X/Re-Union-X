// I-478 (61espresso, 22-12): the maximum AP and Keyblade cost of the original: base misc 301 / 302 (16 AP, 38 cost) + the Avatar Board
// nodes, whatever the level. Every board of both genders = 198 AP and 223 cost, as in two original videos (LV 316 and LV 421).
//   node server/test-ap-cost-max.js
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

if (!fs.existsSync(path.join(__dirname, 'master_data', 'sphereMasu.json'))) { console.log('skipped: no master_data'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-apcost-'));
process.env.KHUX_SAVE = path.join(dir, 'player.json');
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
const call = (fn, ...a) => { let b = null; fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a); return b; };
call(t.respondUserCreate, { name: 'T', unionId: 1 });
const p = t.player;
const need = (lv) => t.masterRows('player').find((r) => r.lv === lv).needExp;
const at = (lv, bonus) => {
  p.lux = need(lv); p.sphereBonus = { hp: 0, ap: 0, cost: 0, ...bonus };
  const u = call(t.respondUser, {}).userData;
  return [u.userDetail.level, u.userPoint.maxAp, u.userDetail.maxDeckCost];
};
// the nodes of the level boards (type 1) and of the premium boards (type 2, without the KEPT twins 55xxxxx), both genders
const masu = new Map(t.masterRows('sphereMasu').map((r) => [r.masuId, r]));
const all = { ap: 0, cost: 0 };
for (const s of t.masterRows('sphere')) {
  if (s.type !== 1 && !(s.type === 2 && s.sphereBoardId < 5500000)) continue;
  const m = masu.get(s.masuId);
  m.rewardSelect.forEach((sel, i) => { if (sel === 21) all.ap += m.rewardValue[i]; if (sel === 22) all.cost += m.rewardValue[i]; });
}
const got = [at(1), at(200), at(316, all), at(421, all)];
console.log = log;
assert.deepStrictEqual(got, [[1, 16, 38], [200, 16, 38], [316, 198, 223], [421, 198, 223]]);
fs.rmSync(dir, { recursive: true, force: true });
console.log('OK: original maximum AP and Keyblade cost');
