#!/usr/bin/env node
// PvP Part 6 Tasks 2-3 (plan docs/superpowers/plans/2026-12-01-pvp-part6.md): the Bronze / Silver / Gold Ticket Draws (N40755)
// are drawable with their tickets, listed in every week after their story unlock (user 01-12), with uniform levels; the
// Platinum Ticket Draw stays listed after its original end.
'use strict';
const assert = require('assert');
const path = require('path');
const gacha = require('./gacha');
const gachaData = require('./gacha-data');

const catalog = gacha.withTicketDraws(gachaData.loadCatalog(path.join(__dirname, 'game_data', 'gacha_catalog.json')));
const banners = catalog.banners;
const byRow = (id) => banners.find((b) => b.rowId === id);
const SIZES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const listed = (q, day) => gacha.shopBanners(banners, { storyQuest: q, storyDay: day, shopFrom: day, shopTo: day, sizes: SIZES })
  .map((b) => b.rowId);
const medals = new Map(require('./master_data/medal.json').map((m) => [m.medalId, m]));

const tests = {
  ticket_draws_listed_after_unlock() {
    const ids = listed(979, '2021-03-02');
    for (const id of ['B0309', 'B0311', 'B0392', 'B0456']) assert.ok(ids.includes(id), `${id} listed in 2021`);
    assert.ok(!ids.includes('B0312'), 'the old Silver LV 3-8 draw stays off');
  },
  ticket_draws_wait_for_unlock() {
    const ids = listed(749, '2018-06-01');
    for (const id of ['B0309', 'B0311', 'B0392']) assert.ok(!ids.includes(id), `${id} before quest 750`);
    const at780 = listed(780, '2018-06-01');
    assert.ok(at780.includes('B0311') && !at780.includes('B0392'), 'Silver LV 4-8 from quest 790');
  },
  platinum_draw_listed_after_2020_10_20() {
    assert.ok(listed(979, '2021-01-12').includes('B0456'));
  },
  // final review: a full Shop (SHOP_MAX rotation banners in the week, plus seasonals) must not push the always-listed draws out
  always_listed_survive_a_full_shop() {
    const rot = Array.from({ length: 25 }, (_, i) => ({ rowId: `X${i}`, drawMedalTypeId: 90000 + i, name: `Deal ${i}`, payType: 1,
      lotCount: 10, prices: [3000], unlockQuest: 0, start: '2020-09-10', end: '2020-09-16', pool: { mode: 'list' } }));
    const sea = [{ rowId: 'S1', drawMedalTypeId: 95001, name: 'Season', payType: 1, lotCount: 10, prices: [3000], unlockQuest: 0, start: '2020-09-10' }];
    const out = gacha.shopBanners([...rot, ...banners], { storyQuest: 979, storyDay: '2020-09-10', shopFrom: '2020-09-10', shopTo: '2020-09-16',
      sizes: SIZES, seasonal: sea }).map((b) => b.rowId);
    assert.ok(out.length <= gacha.SHOP_MAX, `${out.length} banners`);
    for (const id of ['B0309', 'B0311', 'B0392', 'B0456']) assert.ok(out.includes(id), `${id} kept in a full Shop`);
    assert.strictEqual(out[0], 'S1', 'seasonal still first');
  },
  // final review: B0370's Details must not promise the «10 purchases = one LV 8» rule this server does not reproduce
  blue_fairy_deal_text_honest() {
    const b = byRow('B0370');
    for (const t of [b.guaranteesText || '', b.notes || '']) assert.ok(!/If bought 10 times/.test(t) || /not reproduced/i.test(t), t);
  },
  ticket_draw_pools() {
    const want = { B0309: [1, 3], B0392: [4, 8], B0311: [5, 8] };
    for (const [id, [lo, hi]] of Object.entries(want)) {
      const ev = byRow(id).pool.evolve;
      assert.deepStrictEqual(ev.map(([, lv]) => lv), Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), id);
      for (const [mid, lv] of ev) {
        const m = medals.get(mid);
        assert.ok(m && m.name === `Blue Fairy [SA Bonus LV ${lv}]`, `${id} ${mid} ${m && m.name}`);
      }
    }
  },
  ticket_draw_levels_uniform() {
    const ex = gachaData.expandPool(byRow('B0311'), catalog, '2021-03-02');
    const w = ex.weighted.map(([, p]) => p);
    assert.ok(w.every((p) => Math.abs(p - w[0]) < 1e-9), `weights ${w}`);
  },
  ticket_draw_spends_one_ticket() {
    const player = { drawTicket1: 2, drawTicket2: 3, drawTicket3: 4, drawPoints: 7, limitedDrawTicket1: 5 };
    const ctx = { realMs: Date.now(), freeSlots: 100, sizes: SIZES, storyQuest: 979 };
    const gold = byRow('B0311');
    assert.strictEqual(gacha.checkDraw(gold, player, { drawMedalTypeId: gold.drawMedalTypeId, count: 5 }, ctx), null);
    gacha.payDraw(gold, player, Date.now(), false);
    assert.deepStrictEqual([player.drawTicket1, player.drawTicket2, player.drawTicket3, player.drawPoints, player.limitedDrawTicket1], [2, 3, 3, 7, 5]);
    const bronze = byRow('B0309');
    gacha.payDraw(bronze, player, Date.now(), false);
    assert.strictEqual(player.drawTicket1, 1);
    const ex = gachaData.expandPool(gold, catalog, '2021-03-02');
    const r = gachaData.rollDraw(gold, ex, () => 0.5);
    assert.strictEqual(r.medalIds.length, 5);
  },
  ticket_draw_needs_a_ticket() {
    const player = { drawTicket1: 0, drawTicket2: 0, drawTicket3: 0 };
    const ctx = { realMs: Date.now(), freeSlots: 100, sizes: SIZES, storyQuest: 979 };
    const silver = byRow('B0392');
    assert.ok(gacha.checkDraw(silver, player, { drawMedalTypeId: silver.drawMedalTypeId, count: 5 }, ctx), 'refused without a ticket');
  },
  // I-142: the two Blue Fairy Deals (Jewels) drew nothing (pool by names absent from catalog.medals): built from the medal ids
  // with the notices' guaranteed medal (N43464: one LV 5; N46658: LV 5 and up with one LV 8)
  blue_fairy_deals_drawable() {
    for (const [id, lo, first, lot] of [['B0370', 3, 301499, 10], ['B0418', 5, 301502, 5]]) {
      const b = byRow(id);
      assert.strictEqual(b.pool.mode, 'evolve', id);
      assert.deepStrictEqual(b.pool.evolve.map(([, lv]) => lv), Array.from({ length: 9 - lo }, (_, i) => lo + i), id);
      const ex = gachaData.expandPool(b, catalog, '2018-12-01');
      for (const seed of [0.01, 0.5, 0.99]) {
        const r = gachaData.rollDraw(b, ex, () => seed);
        assert.strictEqual(r.medalIds.length, lot);
        assert.strictEqual(r.medalIds[0], first, `${id} guaranteed medal`);
        assert.ok(r.medalIds.every((m) => b.pool.evolve.some(([x]) => x === m)));
      }
    }
  },
  // web Catalog: Bronze / Silver / Gold rows with their own ticket icons; the client's Catalog plate stays on payType 3 (I-135)
  catalog_icons_and_plate() {
    assert.deepStrictEqual(['B0309', 'B0392', 'B0311'].map((id) => gacha.payGroupOf(byRow(id))), ['bronze', 'silver', 'gold']);
    for (const k of ['bronze', 'silver', 'gold']) assert.ok(gacha.PAY_ICON_KEYS.includes(k), k);
    assert.strictEqual(gacha.CATALOG_PAY_TYPE, 3);
    assert.strictEqual(gacha.catalogPlate('').payType, 3);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
