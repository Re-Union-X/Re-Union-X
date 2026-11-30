#!/usr/bin/env node
// PvP Part 1 Task 2 (plan docs/superpowers/plans/2026-11-30-pvp.md): week rotation and daily tries.
'use strict';
const assert = require('assert');
const rules = require('./pvp-rules');

const wk = (pvpId, start, hold) => ({ pvp: { pvpId, startTime: `${start} 07:00:00`, validHoldKeyblade: hold.length, holdKeyblade: [...hold, 0, 0] } });
const A = wk(1, '2018-06-05', [3000]), B = wk(2, '2018-06-12', [3000, 8000]), C = wk(3, '2018-06-19', [8000]);
const X = wk(4, '2018-06-26', [99000]); // series nobody owns
const LATE = wk(5, '2021-01-05', [3000]);
const ALL = [A, B, C, X, LATE];
const owned = new Set([3000, 8000]);
// medals 11..15 with attack 100..900 rising by id except 11 (owned by the player); normal decks by kb, slots by kb (default 3)
const MEDALS = [[11, 500], [12, 400], [13, 700], [14, 800], [15, 900]].map(([userMedalId, attack]) => ({ userMedalId, attack }));
const deckCtx = (normal, slots = {}) => ({ medals: MEDALS.slice(), normalDeck: (kb) => normal[kb] || [], slots: (kb) => slots[kb] || 3 });

const tests = {
  picks_in_date_order_and_cycles() {
    const s = rules.newState();
    const ids = [10, 11, 12, 13].map((weekIndex) => rules.pickWeek(ALL, s, { weekIndex, ownedSeries: owned, storyDate: '2019-01-01' }).pvp.pvpId);
    assert.deepStrictEqual(ids, [1, 2, 3, 1]);
  },
  skips_weeks_without_owned_keyblades() {
    const s = rules.newState();
    for (let i = 0; i < 8; i++) assert.notStrictEqual(rules.pickWeek(ALL, s, { weekIndex: i, ownedSeries: owned, storyDate: '2019-01-01' }).pvp.pvpId, 4);
  },
  only_first_valid_hold_keyblades_count() {
    const s = rules.newState();
    const w = { pvp: { pvpId: 9, startTime: '2018-06-05 07:00:00', validHoldKeyblade: 1, holdKeyblade: [3000, 99000, 99000] } };
    assert.strictEqual(rules.pickWeek([w], s, { weekIndex: 1, ownedSeries: owned, storyDate: '2019-01-01' }).pvp.pvpId, 9);
  },
  hold_ids_compared_by_series() {
    // holdKeyblade holds keybladeIds (3000 Lady Luck); ownership is by series (keyblade.category: 3010 Lady Luck +1 is 301 too)
    const s = rules.newState();
    const seriesOf = (id) => ({ 3000: 301, 3010: 301, 8000: 1101 }[id]);
    const w = rules.pickWeek([A], s, { weekIndex: 1, ownedSeries: new Set([301]), storyDate: '2019-01-01', seriesOf });
    assert.strictEqual(w && w.pvp.pvpId, 1);
    assert.strictEqual(rules.pickWeek([C], rules.newState(), { weekIndex: 1, ownedSeries: new Set([301]), storyDate: '2019-01-01', seriesOf }), null);
  },
  story_date_filter() {
    const s = rules.newState();
    for (let i = 0; i < 8; i++) assert.notStrictEqual(rules.pickWeek(ALL, s, { weekIndex: i, ownedSeries: owned, storyDate: '2019-01-01' }).pvp.pvpId, 5);
    const s2 = rules.newState();
    assert.strictEqual(rules.pickWeek(ALL, s2, { weekIndex: 1, ownedSeries: owned, storyDate: '2018-06-05' }).pvp.pvpId, 1);
  },
  no_week_qualifies() {
    const s = rules.newState();
    assert.strictEqual(rules.pickWeek(ALL, s, { weekIndex: 7, ownedSeries: new Set(), storyDate: '2019-01-01' }), null);
    assert.strictEqual(rules.pickWeek(ALL, s, { weekIndex: 7, ownedSeries: owned, storyDate: '2018-01-01' }), null);
    assert.strictEqual(s.weeks[7], 0); // stored as «no week» (final review I1)
  },
  week_is_stable_inside_game_week() {
    const s = rules.newState();
    const first = rules.pickWeek(ALL, s, { weekIndex: 20, ownedSeries: new Set([3000]), storyDate: '2018-06-05' }).pvp.pvpId;
    const again = rules.pickWeek(ALL, s, { weekIndex: 20, ownedSeries: new Set([3000, 8000, 99000]), storyDate: '2021-12-31' }).pvp.pvpId;
    assert.strictEqual(again, first);
  },
  no_week_then_keyblade_stays_off_until_next_week() {
    // the client reads the pvp masters once per revision: an «off» game week must stay off even if a Keyblade arrives mid-week
    const s = rules.newState();
    assert.strictEqual(rules.pickWeek(ALL, s, { weekIndex: 30, ownedSeries: new Set(), storyDate: '2019-01-01' }), null);
    assert.strictEqual(rules.pickWeek(ALL, s, { weekIndex: 30, ownedSeries: owned, storyDate: '2019-01-01' }), null);
    assert.strictEqual(rules.pickWeek(ALL, s, { weekIndex: 31, ownedSeries: owned, storyDate: '2019-01-01' }).pvp.pvpId, 1);
  },
  // ---- Part 2: PvP setups ----
  seed_copies_normal_deck() {
    const s = rules.newState();
    const out = rules.deckSetups(s, [1], deckCtx({ 1: [11, 12, 0] }));
    assert.deepStrictEqual(out[1], [11, 12, 15]); // 15 = strongest free (attack 900)
  },
  seed_resolves_shared_medal() {
    const s = rules.newState();
    const out = rules.deckSetups(s, [1, 2], deckCtx({ 1: [11, 12], 2: [12, 13] }, { 1: 2, 2: 2 }));
    assert.deepStrictEqual(out[1], [11, 12]);
    assert.deepStrictEqual(out[2], [15, 13]);
  },
  seed_optimizes_without_normal_deck() {
    const s = rules.newState();
    assert.deepStrictEqual(rules.deckSetups(s, [1], deckCtx({ 1: [0, 0, 0] }))[1], [15, 14, 13]);
  },
  seed_with_few_medals() {
    const s = rules.newState();
    const ctx = { medals: [{ userMedalId: 21, attack: 5 }, { userMedalId: 22, attack: 9 }], normalDeck: () => [], slots: () => 3 };
    assert.deepStrictEqual(rules.deckSetups(s, [1], ctx)[1], [22, 21, 0]);
  },
  saved_setup_kept() {
    const s = rules.newState();
    rules.deckSetups(s, [1], deckCtx({ 1: [11, 12, 0] }));
    assert.deepStrictEqual(rules.deckSetups(s, [1], deckCtx({ 1: [13, 14, 15] }))[1], [11, 12, 15]);
  },
  deck_drops_unowned_and_refills() {
    const s = rules.newState();
    s.decks[1] = [11, 12, 13];
    const ctx = deckCtx({}); ctx.medals = ctx.medals.filter((m) => m.userMedalId !== 12);
    assert.deepStrictEqual(rules.deckSetups(s, [1], ctx)[1], [11, 15, 13]);
  },
  save_refuses_shared_medal() {
    const s = rules.newState();
    s.decks = { 1: [11], 2: [13] };
    const r = rules.saveSetups(s, [{ kbId: 1, medals: [11] }, { kbId: 2, medals: [11] }], deckCtx({}));
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(s.decks, { 1: [11], 2: [13] });
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 2, medals: [11] }], deckCtx({})).ok, false); // 11 is in kb 1's stored setup
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 2, medals: [14, 0] }], deckCtx({})).ok, true);
    assert.deepStrictEqual(s.decks[2], [14, 0]);
  },
  save_refuses_unowned() {
    const s = rules.newState();
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 1, medals: [99] }], deckCtx({})).ok, false);
  },
  removals_list_slots() {
    const s = rules.newState();
    s.decks = { 1: [11, 12], 2: [13] };
    assert.deepStrictEqual(rules.removalsOf(s, [12, 13]), [
      { userKeybladeId: 1, slotNumber: 2, isRemovePetBaseSlot: 0 }, { userKeybladeId: 2, slotNumber: 1, isRemovePetBaseSlot: 0 }]);
    assert.strictEqual(rules.pvpDeckId(5), 9000005);
  },
  // ---- Part 2 final review ----
  zeros_refilled_when_medals_arrive() {
    // I1: a server-filled 0 is not a slot the player chose empty: it is refilled once medals exist
    const s = rules.newState();
    const few = { medals: [{ userMedalId: 1, attack: 5 }], normalDeck: () => [], slots: () => 3 };
    assert.deepStrictEqual(rules.deckSetups(s, [10], few)[10], [1, 0, 0]);
    const more = { medals: [1, 2, 3, 4].map((id) => ({ userMedalId: id, attack: id })), normalDeck: () => [], slots: () => 3 };
    assert.deepStrictEqual(rules.deckSetups(s, [10], more)[10], [1, 4, 3]);
  },
  player_empty_slot_kept_after_save() {
    const s = rules.newState();
    const ctx = deckCtx({});
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 1, medals: [11, 0, 0] }], { ...ctx, kbIds: [1] }).ok, true);
    assert.deepStrictEqual(rules.deckSetups(s, [1], ctx)[1], [11, 0, 0]);
  },
  new_slots_after_evolve_are_filled() {
    const s = rules.newState();
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 1, medals: [11, 0, 0] }], { ...deckCtx({}), kbIds: [1] }).ok, true);
    assert.deepStrictEqual(rules.deckSetups(s, [1], deckCtx({}, { 1: 5 }))[1], [11, 15, 14, 0, 0]);
  },
  save_ignores_kb_not_in_play() {
    // I4: a posted setup of a Keyblade not in play is not stored
    const s = rules.newState();
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 1, medals: [11] }, { kbId: 99, medals: [12] }], { ...deckCtx({}), kbIds: [1] }).ok, true);
    assert.deepStrictEqual(Object.keys(s.decks), ['1']);
  },
  save_caps_at_slots() {
    const s = rules.newState();
    assert.strictEqual(rules.saveSetups(s, [{ kbId: 1, medals: [11, 12, 13, 14, 15] }], { ...deckCtx({}), kbIds: [1], slots: () => 3 }).ok, true);
    assert.deepStrictEqual(s.decks[1], [11, 12, 13]);
  },
  removals_only_in_play() {
    const s = rules.newState();
    s.decks = { 1: [11], 2: [11] };
    assert.deepStrictEqual(rules.removalsOf(s, [11], [2]), [{ userKeybladeId: 2, slotNumber: 1, isRemovePetBaseSlot: 0 }]);
  },
  tries_reset_per_day() {
    const s = rules.newState();
    assert.strictEqual(rules.TRIES_PER_DAY, 5);
    assert.strictEqual(rules.triesLeft(s, 100), 5);
    for (let i = 0; i < 5; i++) assert.strictEqual(rules.useTry(s, 100), true);
    assert.strictEqual(rules.useTry(s, 100), false);
    assert.strictEqual(rules.triesLeft(s, 100), 0);
    assert.strictEqual(rules.triesLeft(s, 101), 5);
  },
  state_does_not_grow() {
    const s = rules.newState();
    for (let d = 0; d < 40; d++) rules.useTry(s, d);
    for (let w = 0; w < 40; w++) rules.pickWeek(ALL, s, { weekIndex: w, ownedSeries: owned, storyDate: '2019-01-01' });
    assert.ok(Object.keys(s.days).length <= 8, `days ${Object.keys(s.days).length}`);
    assert.ok(Object.keys(s.weeks).length <= 8, `weeks ${Object.keys(s.weeks).length}`);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
