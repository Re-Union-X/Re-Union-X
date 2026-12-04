// I-359 (user rulings 02-12-2026): the KIND of an Event Quests (census type EQ) entry of the Event Catalog, event-kinds.js.
// Synthetic names for the rules; the live index (server/game_data/events.json, git-ignored) when present: every EQ entry the
// catalogue lists gets a kind, so a new event that fits no rule fails here until it is classified (a rule or kindOverrides).
//   node server/test-event-kinds.js
'use strict';
const assert = require('assert');
const fs = require('fs'); const path = require('path');
const kinds = require('./event-kinds');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'event_config.json'), 'utf8'));
const eq = (name, extra = {}) => ({ censusId: 'EV-9999', name, type: 'EQ', quests: [], ...extra });
let failed = 0;
const tests = {
  // ten kinds, no «Campaigns» (user 02-12: notice-only entries are informative, not in the catalogue), in the chip order of the mock
  kind_list() {
    assert.deepStrictEqual(kinds.KIND_OPTS.map((o) => o[1]), ['Boss Battles', 'Restriction Challenges', 'Cups & Gauntlets', 'Daily Challenges', 'Time Attack',
      'Medals & Materials', 'Big Bonus Challenges', 'World & Character Events', 'Surprise Gifts', 'Beginner Quests']);
    const { SPECIAL_ICON_KEYS } = require('./special-pages');
    for (const [k, l, ic] of kinds.KIND_OPTS) {
      assert.ok(/^[a-z]+$/.test(k), `key ${k}`);
      assert.ok(SPECIAL_ICON_KEYS.includes(ic), `${l}: an icon key served (${ic})`);
    }
    assert.ok(!kinds.KIND_OPTS.some((o) => /Campaign/.test(o[1])));
  },
  // the first name rule that matches, in the order of the proposal (Surprise before Daily, Medals before Daily, Big Bonus before Boss)
  name_rules() {
    const k = (n) => kinds.kindOf(eq(n));
    assert.strictEqual(k('Surprise Event (5/15) [Moon Gems]'), 'gift');
    assert.strictEqual(k('Daily Draw Tickets Event!'), 'gift', 'Draw Ticket before Daily');
    assert.strictEqual(k('Tutorial Quests'), 'begin');
    assert.strictEqual(k("A Beginner's Welcome!"), 'begin');
    assert.strictEqual(k('Daily Munny Event'), 'medal', 'Daily Munny stays in Medals & Materials (user 02-12)');
    assert.strictEqual(k('Daily Enhancement Event'), 'medal');
    assert.strictEqual(k('BIG Bonus Challenge Defeat Gummi Dragon'), 'bonus', 'case-insensitive, before Boss');
    assert.strictEqual(k('Swiftstriker Championship! #1'), 'time');
    assert.strictEqual(k('Time Missions! (3/26)'), 'time');
    assert.strictEqual(k('The Hades Cup (September 2018)'), 'cup');
    assert.strictEqual(k('New Challenge Event!'), 'cup');
    assert.strictEqual(k('New Challenge Event Arrives!'), 'rule', '^New Challenge Event!$ only');
    assert.strictEqual(k('Daily Jewel Challenge'), 'daily');
    assert.strictEqual(k('Defeat Titan!'), 'boss');
    assert.strictEqual(k('[Updated] Defeat Titan!'), 'boss');
    assert.strictEqual(k('Dragon Maleficent Battle Event'), 'boss');
    assert.strictEqual(k('Get SN++ - TR Mickey!'), 'boss');
    // I-348 part 5: the Proud / Proud+ Quests («the mightiest enemies around», notice 17717) with the Proud Event bosses
    for (const n of ['Power Proud+ Quests', 'Speed Proud+ Quests', 'Magic Proud+ Quests']) assert.strictEqual(k(n), 'boss', n);
    assert.strictEqual(k('Tier 4 or Below Challenge!'), 'rule');
    assert.strictEqual(k('One-Shot Damage Challenge!'), 'rule');
    assert.strictEqual(k('Help the Seven Dwarfs!'), 'world');
    assert.strictEqual(k('Fantastical Fireworks!'), 'world');
    // no Campaigns rule: a campaign name fits nothing; no quest-name rule either (the special cases are kindOverrides)
    assert.strictEqual(k('Jewel Box Campaign Reminder!'), null);
    assert.strictEqual(kinds.kindOf(eq('Earn Jewels while Leveling Up your Nova!', { quests: [{ name: 'Daily Challenge 1' }] })), null);
    // only Event Quests have a kind
    assert.strictEqual(kinds.kindOf({ ...eq('Defeat Titan!'), type: 'GEM' }), null);
    assert.strictEqual(kinds.kindOf({ censusId: 'X', name: 'Defeat Titan!' }), 'boss', 'no type = EQ');
  },
  // per-censusId overrides (event_config.json kindOverrides) win over the name rules; an unknown kind key stops
  overrides() {
    assert.strictEqual(kinds.kindOf(eq('Swiftstriker Championship! #4', { censusId: 'EV-0931' }), { 'EV-0931': 'cup' }), 'cup');
    assert.throws(() => kinds.kindOf(eq('Defeat Titan!'), { 'EV-9999': 'nope' }), /unknown kind/);
    const o = CONFIG.kindOverrides;
    assert.ok(o && typeof CONFIG.kindOverridesNote === 'string', 'kindOverrides with its note in event_config.json');
    assert.deepStrictEqual(o, { 'EV-0095': 'daily', 'EV-0931': 'cup' });
    for (const v of Object.values(o)) assert.ok(kinds.KIND_OPTS.some((x) => x[0] === v), v);
  },
  // unkinded: the EQ entries of a list without a kind field (make-events.js patch stops on them)
  unkinded() {
    const list = [{ ...eq('A'), kind: 'boss' }, eq('B'), { ...eq('C'), type: 'GEM' }];
    assert.deepStrictEqual(kinds.unkinded(list).map((e) => e.name), ['B']);
  },
};
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.stack}`); }
}

// the live index: every EQ entry the Event Catalog lists (event-pages.js eventEntriesOf: no informative notice, no board-only
// entry) gets a kind from the rules and kindOverrides; an index made after I-359 carries the same value in its `kind` field
try {
  let index = null;
  try { index = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'events.json'), 'utf8')); } catch (e) { /* no live index */ }
  if (index) {
    const listed = require('./event-pages').eventEntriesOf(index).filter((e) => String(e.type || 'EQ') === 'EQ');
    const none = listed.filter((e) => !kinds.kindOf(e, CONFIG.kindOverrides));
    assert.deepStrictEqual(none.map((e) => `${e.censusId} ${e.name}`), [], 'EQ entries with no kind: add a rule or a kindOverrides entry');
    for (const e of listed) if (e.kind) assert.strictEqual(e.kind, kinds.kindOf(e, CONFIG.kindOverrides), `${e.censusId}: kind of the index`);
    const n = {};
    for (const e of listed) n[kinds.kindOf(e, CONFIG.kindOverrides)] = (n[kinds.kindOf(e, CONFIG.kindOverrides)] || 0) + 1;
    console.log(`ok live: ${listed.length} EQ entries listed, ${kinds.KIND_OPTS.map((o) => `${o[1]} ${n[o[0]] || 0}`).join(', ')}`);
  } else console.log('skip live: no game_data/events.json');
} catch (e) { failed++; console.error(`FAIL live: ${e.stack}`); }

if (failed) { console.error(`test-event-kinds: ${failed} FAIL`); process.exit(1); }
console.log('test-event-kinds: OK');
