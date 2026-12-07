// Booster rows of the master emblem and medal group codes (make-emblems.js): node server/test-make-emblems.js
'use strict';
const assert = require('assert');
const me = require('./make-emblems');
const clock = require('./clock');

const fields = (o) => ({ category: 0, attribute: 0, source: 0, keybladeCategory: 0, slot1: 0, slot2: 0, slot3: 0, slot4: 0, slot5: 0, upperParam: 0, ...o });
const P25 = { emblemId: 1811001, imageId: 6, sortId: 1811001, name: 'P Booster +25%', description: 'P SP Attack +25%', spanDays: 21,
  start: '2017-11-09 00:00:00', expiry: { date: '2017-11-30 23:59:59', source: 'notice' }, labels: ['boosterEffect'],
  effect: { kind: 'attribute', fields: fields({ category: 2, attribute: 3, upperParam: 2500 }) } };
const MICKEY = { emblemId: 1811007, imageId: 40, sortId: 1811007, name: 'Booster [Mickey] +25%', description: 'Mickey Medal SP Attack +25%', spanDays: 14,
  labels: ['boosterEffect'], effect: { kind: 'group', fields: fields({ category: 2, source: 181101, upperParam: 2500 }) } };

const tests = {
  // the 16 client fields in the client's order, effect fields from the record, a far endTime
  row_fields_from_effect() {
    const { rows } = me.makeEmblems({ boosters: [P25] });
    assert.deepStrictEqual(Object.keys(rows[0]), ['emblemId', 'imageId', 'sortId', 'name', 'description', ...me.FIELDS, 'endTime']);
    assert.strictEqual(rows[0].category, 2); assert.strictEqual(rows[0].attribute, 3); assert.strictEqual(rows[0].upperParam, 2500);
    assert.strictEqual(rows[0].endTime, me.FAR);
  },
  // an unbuilt name has no row and no index entry
  unbuilt_not_written() {
    const { rows, index } = me.makeEmblems({ boosters: [P25], unbuilt: [{ name: 'Booster [Toy Story] +5%', reason: 'boosterEffectUnknown' }] });
    assert.strictEqual(rows.length, 1); assert.ok(!index.byName['Booster [Toy Story] +5%']);
  },
  // the index keeps the span of the record and every id of a name
  span_days_and_names() {
    const twin = { ...P25, emblemId: 1811002, sortId: 1811002 };
    const { index } = me.makeEmblems({ boosters: [twin, P25] });
    assert.strictEqual(index.byId[1811001].spanDays, 21);
    assert.deepStrictEqual(index.byName['P Booster +25%'], [1811001, 1811002]);
  },
  // group codes go after the series code, validSource counts them, twice changes nothing
  group_codes_added_once() {
    const medals = [{ medalId: 10, source: [2, 0, 0], validSource: 1 }, { medalId: 11, source: [7, 0, 0], validSource: 1 }];
    assert.strictEqual(me.addGroupCodes(medals, { 181101: [10] }), 1);
    assert.deepStrictEqual(medals[0].source, [2, 181101, 0]); assert.strictEqual(medals[0].validSource, 2);
    assert.deepStrictEqual(medals[1].source, [7, 0, 0]);
    assert.strictEqual(me.addGroupCodes(medals, { 181101: [10] }), 0);
  },
  // three group codes and a series code no Booster uses (Prime - Illustrated Roxas / Axel 7★ R: Org XIII, 7★ R, Prime 7★):
  // the series code gives its slot; a series code a Booster uses is kept (the extra group code is then left out)
  group_codes_take_unused_series_slot() {
    const medals = [{ medalId: 10, source: [7, 0, 0], validSource: 1 }, { medalId: 11, source: [7, 0, 0], validSource: 1 }];
    const groups = { 180702: [10, 11], 180771: [10, 11], 181111: [10, 11] };
    assert.strictEqual(me.addGroupCodes(medals, groups, new Set([180702, 180771, 181111])), 2);
    assert.deepStrictEqual(medals[0].source, [181111, 180702, 180771]); assert.strictEqual(medals[0].validSource, 3);
    assert.strictEqual(me.addGroupCodes(medals, groups, new Set([180702, 180771, 181111])), 0);
    const kept = [{ medalId: 12, source: [7, 0, 0], validSource: 1 }];
    me.addGroupCodes(kept, { 180702: [12], 180771: [12], 181111: [12] }, new Set([7, 180702, 180771, 181111]));
    assert.deepStrictEqual(kept[0].source, [7, 180702, 180771]);
  },
  // the served endTime of an owned Booster is the player's own, in fake time; the others keep the far date
  served_end_time_per_player() {
    const { rows } = me.makeEmblems({ boosters: [P25, MICKEY] });
    const until = Date.UTC(2026, 10, 30, 7, 59, 59), off = -189302400000;
    const out = me.servedRows(rows, { 1811001: until }, (ms) => clock.fakeString(ms, off));
    assert.strictEqual(out.find((r) => r.emblemId === 1811001).endTime, clock.fakeString(until, off));
    assert.strictEqual(out.find((r) => r.emblemId === 1811007).endTime, me.FAR);
  },
  // a Booster not owned yet: session start + its span, so one obtained during the session shows about its expiry at once
  served_unowned_session_span() {
    const { rows } = me.makeEmblems({ boosters: [P25, MICKEY] });
    const t = Date.UTC(2026, 10, 14), off = 0;
    const out = me.servedRows(rows, {}, (ms) => clock.fakeString(ms, off), t, (id) => (id === 1811007 ? 14 : 0));
    assert.strictEqual(out.find((r) => r.emblemId === 1811007).endTime, clock.fakeString(t + 14 * 86400000, off));
    assert.strictEqual(out.find((r) => r.emblemId === 1811001).endTime, me.FAR);
  },
  // the Booster icons the served rows need and originals.tsv does not import (user 23-11: Booster [Donald] showed the Jewel icon)
  missing_icons_from_originals() {
    const rows = [{ imageId: 6 }, { imageId: 12 }, { imageId: 6 }, { imageId: 51 }];
    const tsv = '# 55. Booster icons\nimg/ui/emblem/Emblem_6.png\tjp\nimg/ui/emblem/Emblem_51.png\tloc\t=x\n';
    assert.deepStrictEqual(me.missingIcons(rows, tsv), [12]);
  },
  // user report 07-12: «Booster [Pinocchio] +5%» (1803006) raised Judy & Nick. Original: khuxwiki lists it under «Magic Boosters
  // (every Magic Medal)», its donor description is «M SP Attack +5%»: the bracket is the icon. Rule kept in the live master: a Medal
  // Booster without a group code (source 0) has an attribute / Upright / Reversed description; a description naming a group has
  // its code; 1803006 covers every Magic medal (attribute 5, source 0), so Judy & Nick (Magic) is boosted as in the original
  live_master_generic_boosters_by_description() {
    const fs = require('fs'), path = require('path');
    const m = path.join(__dirname, 'master_data', 'emblem.json');
    if (!fs.existsSync(m)) return;
    const rows = JSON.parse(fs.readFileSync(m, 'utf8')).filter((r) => r.category === 2);
    const generic = /^(P|S|M) SP Attack \+\d+%$|^(Upright|Reversed) Medal SP Attack \+\d+%$/;
    const bad = rows.filter((r) => (r.source === 0) !== generic.test(r.description)).map((r) => `${r.emblemId} ${r.name}: «${r.description}» source ${r.source}`);
    assert.deepStrictEqual(bad, [], 'source 0 exactly for the attribute / orientation descriptions');
    const pin = rows.find((r) => r.emblemId === 1803006);
    if (pin) { assert.strictEqual(pin.source, 0); assert.strictEqual(pin.attribute, 5); assert.strictEqual(pin.description, 'M SP Attack +5%'); }
  },
  // the live master (when built here): every served Booster has its icon in originals.tsv section 55
  live_master_icons_imported() {
    const fs = require('fs'), path = require('path');
    const m = path.join(__dirname, 'master_data', 'emblem.json');
    if (!fs.existsSync(m)) return;
    const tsv = fs.readFileSync(path.join(__dirname, '..', 'recon', 'tools', 'originals.tsv'), 'utf8');
    assert.deepStrictEqual(me.missingIcons(JSON.parse(fs.readFileSync(m, 'utf8')), tsv), []);
  },
};
let failed = 0;
for (const [n, f] of Object.entries(tests)) { try { f(); console.log('ok', n); } catch (e) { failed++; console.log('FAIL', n, e.message); } }
console.log(failed ? `${failed} failed` : 'test-make-emblems: OK');
process.exit(failed ? 1 : 0);
