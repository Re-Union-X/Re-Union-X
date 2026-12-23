// I-475: the Subslot bonus reaches the Keyblade multipliers (player reports 22/23-12). Without a client:
//   node server/test-subslot-bonus.js [master folder]   (default server/master_data)
// Original Equipment pictures: the same bonus is added to all 5 slots (Starlight +52.2 with 120 Subslots: +4.110 each, above the
// +3.600 a 0.030 per Tier 10 Medal would allow: Tier 10 = +0.035, as khuxwiki). The client adds userKeyblades[].subslotRate / 10000.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-subslotbonus-${process.pid}.json`);
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
delete process.env.KHUX_SUBSLOT_MAX;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const read = (n) => JSON.parse(fs.readFileSync(path.join(MASTER, n + '.json'), 'utf8'));

// the per-Tier rows the client itself reads (battleMisc 1400 + Tier, in 1/10000)
const tierRows = new Map(read('battleMisc').map((r) => [r.battleMiscId, r.value]));
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => tierRows.get(1400 + t)), [10, 20, 50, 80, 120, 160, 200, 250, 300, 350]);
log('ok tier_rows');

const { _test: t } = quiet(() => require('./server'));
const medal = read('medal'), rows = new Map(read('keyblade').map((r) => [r.keybladeId, r]));
const p = t.player, evo = t.kbEvo();
const k = quiet(() => t.ownedKeyblades())[0];
const sent = () => t.userKeybladesData().find((x) => x.userKeybladeId === k.userKeybladeId);
const sub = () => evo.userKeybladeSubslotsData().find((x) => x.keybladeSubslotId === k.userKeybladeId);
p.medals = []; p.medalState = {}; p.medalLocks = {}; p.keybladeSubslots = {};
assert.equal(sent().subslotRate, 0, 'no Subslot Medal, no bonus');
log('ok empty_no_bonus');

const numbers = sub().subslots.map((s) => s.slotNumber);
const t10 = medal.find((r) => r.type === 1 && r.rare === 7 && r.guiltValue === 10), t9 = medal.find((r) => r.type === 1 && r.rare === 7 && r.guiltValue === 9);
p.keybladeSubslots[k.userKeybladeId] = {};
numbers.forEach((n, i) => {
  p.medals.push({ userMedalId: 1000 + i, medalId: i ? t10.medalId : t9.medalId, level: 1, getDatetime: t.realNow() });
  p.keybladeSubslots[k.userKeybladeId][n] = 1000 + i;
});
const sum = 300 + 350 * (numbers.length - 1);
assert.equal(sub().subslotRate, sum, 'Subslot screen: the sum of the Tier rows');
for (const [rate, id] of [[10000], [12000], [16000]].map(([r]) => [r, [...rows.values()].find((x) => x.subslotRate === r).keybladeId])) {
  assert.equal(evo.keybladeSubslotRate({ ...k, keybladeId: id }), Math.trunc(evo.subslotSum({ ...k, keybladeId: id }) * rate / 10000), `x${rate / 10000}`);
}
assert.equal(sent().subslotRate, Math.trunc(sum * rows.get(k.keybladeId).subslotRate / 10000), 'the Keyblade carries the final bonus');
log('ok full_bonus', sent().subslotRate / 10000);

const pre = evo.subslotRemovals(1000).find((x) => x.userKeybladeId === k.userKeybladeId);
assert.equal(pre.subslotRate, sent().subslotRate);
assert.ok(pre.updateSubslotRate < pre.subslotRate);
log('ok preremove');
// I-481: as on the client's Subslot screen, the bonus counts the full slots from the first up to the first empty one
const slots = p.keybladeSubslots[k.userKeybladeId], keep = { ...slots }, rate = rows.get(k.keybladeId).subslotRate;
const expect = (raw, why) => {
  assert.equal(sub().subslotRate, raw, `${why}: Subslot screen`);
  assert.equal(sent().subslotRate, Math.trunc(raw * rate / 10000), `${why}: Keyblade`);
};
slots[numbers[4]] = 0; expect(300 + 350 * 3, 'slot 5 empty');
slots[numbers[4]] = keep[numbers[4]]; expect(sum, 'slot 5 filled again');
slots[numbers[0]] = 0; expect(0, 'slot 1 empty');
slots[numbers[0]] = keep[numbers[0]];
slots[numbers.at(-1)] = 0; expect(sum - 350, 'last slot empty');
slots[numbers.at(-1)] = keep[numbers.at(-1)];
const cut = evo.subslotRemovals(1004).find((x) => x.userKeybladeId === k.userKeybladeId);
assert.equal(cut.updateSubslotRate, Math.trunc((300 + 350 * 3) * rate / 10000), 'preremove: the chain ends at the removed Medal');
log('ok broken_chain');
try { fs.unlinkSync(SAVE); } catch { /* none */ }
