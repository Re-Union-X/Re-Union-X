#!/usr/bin/env node
// PvP Part 4 Task 4 (plan docs/superpowers/plans/2026-12-01-pvp-part4.md): the generator context built by server.js
// (pvpOpponentCtx) from the real master tables and the gacha catalog, and a generated opponent for an original week.
//   node server/test-pvp-ctx.js [master folder]
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-pvpctx-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
process.env.KHUX_PET = '1';
process.on('exit', () => { try { fs.unlinkSync(SAVE); } catch { /* gone */ } });
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const opponents = require('./pvp-opponents');
const rows = (n) => JSON.parse(fs.readFileSync(path.join(MASTER, n + '.json'), 'utf8'));

const week = rows('pvp').find((r) => r.pvpId === 201805);
const ctx = quiet(() => t.pvpOpponentCtx(week, 300000));
const tests = {
  pool_from_catalog() {
    assert.ok(ctx.pool.length > 100, `pool ${ctx.pool.length}`);
    assert.strictEqual(ctx.weekDate, '2018-05-01');
    assert.ok(ctx.pool.some((m) => m.role === 'support') && ctx.pool.some((m) => m.role === 'attack'));
    const medal = new Map(rows('medal').map((r) => [r.medalId, r]));
    for (const m of ctx.pool) assert.ok(medal.get(m.medalId).type === 1 && m.medalId < 1000000);
  },
  // user 01-12: the medals released up to the story date, used only when the week's medals cannot reach the band
  late_pool_by_story_date() {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(ctx.lateDate), `lateDate ${ctx.lateDate}`);
    assert.ok(Array.isArray(ctx.poolLate));
    if (ctx.lateDate > ctx.weekDate) assert.ok(ctx.poolLate.length >= ctx.pool.length);
    else assert.strictEqual(ctx.poolLate.length, 0);
    const late = quiet(() => t.pvpOpponentCtx({ ...week, startTime: '2016-04-07 07:00:00' }, 300000));
    if (late.lateDate > '2016-04-07') assert.ok(late.poolLate.length >= late.pool.length);
  },
  keyblade_series_of_week() {
    const kb = rows('keyblade');
    const cat = (id) => kb.find((r) => r.keybladeId === id).category;
    assert.deepStrictEqual(ctx.keybladeRows.map((s) => s[0].category), week.holdKeyblade.slice(0, week.validHoldKeyblade).map(cat));
    for (const s of ctx.keybladeRows) {
      assert.ok(s.length >= 1 && s.every((r) => r.category === s[0].category));
      for (let i = 1; i < s.length; i++) assert.ok(s[i].lv >= s[i - 1].lv);
    }
  },
  normal_traits_only() {
    const sk = new Map(rows('shuffleskill').map((r) => [r.shuffleSkillId, r]));
    assert.ok(ctx.traits.length > 0);
    for (const x of ctx.traits) assert.strictEqual(sk.get(x.shuffleSkillId).type, 1);
  },
  parts_from_boards() {
    const board = new Set(rows('sphereMasu').flatMap((r) => r.rewardSelect.map((s, i) => (s === 20 || s === 23 ? r.rewardId[i] : 0))).filter(Boolean));
    for (const g of [1, 2]) {
      for (const type of [2, 3, 4, 5, 6, 7]) assert.ok((ctx.parts[g][type] || []).length > 0, `gender ${g} type ${type}`);
      for (const r of [...ctx.parts[g][2], ...ctx.parts[g][7]]) assert.ok(board.has(r.avatarPartsId), `part ${r.avatarPartsId} not a board reward`);
      for (const type of [2, 3, 4, 5, 6, 7]) for (const r of ctx.parts[g][type]) assert.strictEqual(r.gender, g);
    }
  },
  keyblade_element_keys() {
    const e = ctx.keybladeElement(ctx.keybladeRows[0][0], 7000001, 16000001, [8000001, 8000002, 8000003], 10, 5);
    assert.deepStrictEqual(Object.keys(e).sort(), ['burst', 'category', 'deckMedals', 'getDatetime', 'isFavorite', 'keybladeId',
      'skillUpperTotalAttack', 'skillUpperTotalBurst', 'skillUpperTotalDefence', 'skillUpperTotalHp', 'subslotRate', 'totalAttack',
      'totalDefense', 'userDeckId', 'userKeybladeId', 'userKeybladeSubslotId'].sort());
    assert.strictEqual(e.userKeybladeSubslotId, 7000001);
    assert.ok(ctx.petParts.length > 100 && ctx.petParts.every((r) => r.petPartsId && r.partsType));
  },
  generates_for_the_week() {
    const snap = { element: { supportUserId: 1, userName: 'Me', keybladeId: 1 }, userAvatar: { gender: 1 }, userMedals: [], userSkills: [] };
    for (let tier = 1; tier <= 8; tier++) {
      const o = opponents.generate(snap, { vsUserId: 100001, name: 'Corvin', tier, seed: tier }, ctx);
      assert.strictEqual(o.userDecks.length, week.validHoldKeyblade);
      for (const d of o.userDecks) assert.ok(d.deckMedals.every((x) => x > 0), `tier ${tier} deck ${d.deckMedals}`);
    }
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
