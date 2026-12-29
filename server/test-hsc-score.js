// I-493: points of the enemies of the rebuilt High Score Challenge maps (hsc-score.js)
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const h = require('./hsc-score');

const row = (enemyId, score, more = {}) => ({ enemyId, name: `E${enemyId}`, validGrowth: 2, baseLv: [1, 101, 0], hp: [10, 1010, 0], score, ...more });
const enemies = [row(1, [100, 200, 0]), row(2, [1000, 1000, 0]), row(10003, [50, -50, 0]), row(170910114, [500, 500, 0])];
const m = (enemyId, n, level) => ({ enemyId, n, ...(level ? { level } : {}) });
const mapOf = (stageId) => { // a start area, two branches, the target area; `enemies` shares the members of the areas as make-events.js does
  const a = [m(1, 2)], b = [m(1, 1, 51)], c = [m(2, 3)], d = [m(1, 1, 101)];
  return { stageId, level: 1, targetId: 10003, enemies: [a, b, c, d], areas: [{ enemies: [a], next: [1, 2] }, { enemies: [b], next: [3] }, { enemies: [c] }, { enemies: [d] }] };
};
const entry = (stageId, score, border, rates = [2000, 1500, 1000, 1000, 1000, 500]) => ({ quests: [{ stageId }],
  hsc: { milestones: [{ score: 10 }, { score }], thresholds: border ? [{ score: 5 }, { score: border }] : [], bonusMedals: rates.map((rate) => ({ rate })) } });

// levels between two knots, a curve that goes below 0
assert.strictEqual(h.scoreAt(enemies[0], 51), 150);
assert.strictEqual(h.scoreAt(enemies[2], 101), 0);
// best path: 200 + 3,000 (the richer branch) + 200 + target 50
const rowOf = (id) => enemies.find((e) => e.enemyId === id);
assert.strictEqual(h.bestPath(mapOf(4003900), rowOf), 3450);
// the doors of the rooms rule when the map places them: two one-way arms (0 -> 1 or 2 -> 3), and a way back from the last room counts only when it leads to the start
{
  const room = (n, ...to) => ({ enemies: n ? [[{ enemyId: 1, n, level: 1 }]] : [], layout: { doors: to.map((t) => ({ to: t })) } });
  assert.strictEqual(h.bestPath({ level: 1, areas: [room(0, 1, 2), room(1, 3), room(5, 3), room(0, 2)] }, rowOf), 500);
  assert.strictEqual(h.bestPath({ level: 1, areas: [room(0, 1, 2), room(1, 0), room(5, 0, 3), room(0, 2)] }, rowOf), 600, 'two way doors: every room');
  assert.strictEqual(h.bestPath({ level: 1, areas: [room(0, 1, 2), room(1, 3), room(5, 3), room(0, 0)] }, rowOf), 600, 'back to the start: every arm');
}

// a challenge worth too little gets its own rows; another keeps the base ones; a quest with no prizes is never touched
const maps = [mapOf(4003900), mapOf(4003901), mapOf(4003902)];
const out = h.apply(maps, [entry(4003900, 60000, 69000), entry(4003901, 4000)], enemies);
const all = new Map([...enemies, ...out.rows].map((e) => [e.enemyId, e]));
assert.strictEqual(h.bonusOf(entry(1, 10)), 1.65, 'the five best bonus medals, each one once');
assert.strictEqual(h.goalOf(entry(1, 60000, 69000)), 69000, 'the highest of the point prizes and of the rank borders');
assert.ok(Math.abs(h.bestPath(maps[0], (id) => all.get(id)) * 1.65 / h.MARGIN / 69000 - 1) < 0.01, 'a full clear with the five bonus medals is worth the top prize and the margin');
const own = all.get(maps[0].areas[0].enemies[0][0].enemyId);
assert.deepStrictEqual([own.enemyId, own.name, own.hp, own.baseLv], [1390000001, 'E1', [10, 1010, 0], [1, 101, 0]], 'only the points change');
assert.ok(own.score[0] > 1000 && all.get(maps[0].targetId).score[1] === 0);
assert.deepStrictEqual(maps[1], mapOf(4003901));
assert.deepStrictEqual(maps[2], mapOf(4003902));
assert.deepStrictEqual(enemies[0].score, [100, 200, 0], 'the base row stays');
// a second run gives the same result
const again = h.apply(maps, [entry(4003900, 60000, 69000), entry(4003901, 4000)], [...enemies, ...out.rows]);
assert.deepStrictEqual(again.rows, out.rows);

// the copy of an original map: ids through enemySwaps, long ids by their last five digits
const items = [{ stageId: 4003816, enemies: [m(1, 1), m(1, 4), m(170910114, 1)], targets: [170910114] }];
const imp = h.apply([], [entry(4003816, 2750)], enemies, { items, full: { 4003816: 1000 } });
assert.deepStrictEqual(items[0].enemySwaps, [{ from: 1, to: 1381600001 }, { from: 170910114, to: 1381610114 }]);
assert.deepStrictEqual(items[0].targets, [1381610114]);
assert.deepStrictEqual(imp.rows.map((r) => r.score), [[200, 400, 0], [1000, 1000, 0]]);
const two = [{ stageId: 4003816, enemies: [m(170910114, 1), m(10114, 1), m(170910114, 1)], targets: [10114] }];
const twoOut = h.apply([], [entry(4003816, 2750)], [...enemies, row(10114, [1, 1, 0])], { items: two, full: { 4003816: 1000 } });
assert.deepStrictEqual(two[0].enemySwaps, [{ from: 170910114, to: 1381610114 }, { from: 10114, to: 1381699999 }], 'two rows with the same last digits');
assert.deepStrictEqual([two[0].targets, twoOut.rows.map((r) => r.score[0])], [[1381699999], [1000, 2]]);

// I-523 / I-525: a challenge whose original points are known: the enemies of the old scale take the points of the 2021 table, exactly;
// only the others (strong ones, event rows) take the factor the goal needs. The same for a generated map
{
  const es = [row(1, [500, 1000, 0]), row(2, [4000, 8000, 0]), row(3, [150000, 300000, 0]), row(4, [5000, 10000, 0]), row(180100002, [5000, 10000, 0])];
  const table = new Map([row(1, [5000, 10000, 0]), row(2, [40000, 75000, 0]), row(3, [150000, 300000, 0]), row(4, [5000, 10000, 0])].map((r) => [r.enemyId, r]));
  const ids = [1, 2, 3, 4, 180100002];
  const original = { 4003821: { known: 50000, strong: 155000 } };
  const run = (goal, more = {}) => {
    const its = [{ stageId: 4003821, enemies: ids.map((id) => m(id, 1)), targets: [1] }];
    const r = h.apply([], [entry(4003821, goal)], es, { items: its, full: { 4003821: 160000 }, original, table, ...more });
    return { its, r };
  };
  const { r, its } = run(330000); // needs 240,000 = 50,000 + 155,000 x 1.2258
  const f = 190000 / 155000;
  assert.deepStrictEqual(r.rows.map((x) => x.score[0]), [5000, 40000, Math.round(150000 * f), 5000, Math.round(5000 * f)]);
  assert.deepStrictEqual(its[0].targets, [1382100001]);
  assert.deepStrictEqual(run(1000).r.rows.map((x) => x.score[0]), [5000, 40000, 150000, 5000, 5000], 'a low goal never lowers the original points');
  assert.deepStrictEqual(new Set(run(330000, { table: null }).r.rows.map((x, i) => (x.score[0] / es[i].score[0]).toFixed(2))), new Set(['1.50']), 'without the table one factor for all, as before');
  const g = { stageId: 4003821, level: 1, targetId: 1, enemies: [], areas: [{ enemies: [[1, 2, 3, 4].map((id) => m(id, 1))] }] };
  const gen = h.apply([g], [entry(4003821, 330000)], es, { items: [], full: {}, original: { 4003821: {} }, table });
  assert.deepStrictEqual(gen.rows.map((x) => x.score[0]).sort((a, b) => a - b), [5000, 5000, 40000, 185000]);
}

// I-548: an enemy whose full HP is read in original footage gets a curve through that HP, with the points of the original card
{
  const shape = { ...row(181011537, [100, 200, 1000]), baseLv: [1, 100, 9999], validGrowth: 3, hp: [10, 1000, 9000], defense: [1, 2, 3], attack: [4, 5, 6] };
  const bad = { ...row(180100002, [7, 8, 9]), baseLv: [1, 200, 9999], validGrowth: 3, hp: [1, 5000000, 9000000], defense: [70, 80, 90], attack: [70, 80, 90], burst: 3 };
  const good = { ...shape, enemyId: 180100003, defense: [11, 12, 13] }; // on the original points already: its own DEF and ATK
  const its = [{ stageId: 4003821, enemies: [m(180100002, 100), m(180100003, 100), m(3, 1)], targets: [3] }];
  const r = h.apply([], [entry(4003821, 330000)], [shape, bad, good, row(3, [150000, 300000, 0])], { items: its, full: { 4003821: 160000 },
    original: { 4003821: { known: 50000, strong: 155000 } }, table: new Map(), footage: { 4003821: { 180100002: { lv: 100, hp: 500 }, 180100003: { lv: 100, hp: 1000 } } } });
  const [a, b, c] = r.rows;
  assert.deepStrictEqual([a.hp, a.baseLv, a.defense, a.attack, a.score, a.burst], [[5, 500, 4500], [1, 100, 9999], [1, 2, 3], [4, 5, 6], [100, 200, 1000], 3], 'the curve of the reference row through the HP read, no factor on the points');
  assert.deepStrictEqual([b.hp, b.defense, b.score], [[10, 1000, 9000], [11, 12, 13], [100, 200, 1000]]);
  assert.strictEqual(c.score[0], Math.round(150000 * 190000 / 155000), 'the others keep the factor');
  assert.throws(() => h.apply([], [entry(4003821, 330000)], [shape, row(3, [150000, 300000, 0])], { items: [{ stageId: 4003821, enemies: [m(3, 1)], targets: [3] }], full: { 4003821: 160000 },
    original: { 4003821: { known: 50000, strong: 155000 } }, table: new Map(), footage: { 4003821: { 999: { lv: 100, hp: 500 } } } }), /999/, 'an enemy the quest has not is an error');
}

// the served data: every High Score quest (generated, or the copy of an original map) reaches its top prize and its top rank border
// with its five best bonus medals, and squads to spare
const data = (p) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, p), 'utf8')); } catch { return null; } };
const gen = data('game_data/event_gen_maps.json'), ev = data('game_data/events.json'), en = data('master_data/enemy.json'), maps2 = data('game_data/event_maps.json');
if (gen && ev && en && maps2) {
  const donor = require('./enemy-counters-2021').readDonor(), table = donor && donor.enemies;
  const full = data('event_config.json').hscImportedFull;
  const rows = new Map(en.map((e) => [e.enemyId, e])), byStage = new Map(gen.map((g) => [g.stageId, g])), items2 = new Map(maps2.map((x) => [x.stageId, x]));
  let n = 0;
  for (const e of ev.entries.filter((x) => x.available && x.hsc && x.hsc.milestones.length)) for (const q of e.quests) {
    const map = byStage.get(q.stageId), item = items2.get(q.stageId);
    let worth;
    if (map) worth = h.bestPath(map, (id) => rows.get(id));
    else {
      assert.ok(full[q.stageId] > 0, `${e.censusId} quest ${q.stageId}: no points of the original map (event_config.json hscImportedFull)`);
      const known = table && data('event_config.json').hscOriginalPoints[q.stageId];
      const read = (data('event_config.json').hscFootageHp || {})[q.stageId] || {};
      const strongRow = (x) => !read[x.from] && (!known || !h.isKnown(x.from, rows.get(x.from), table));
      const swap = (item.enemySwaps || []).find((x) => h.isScoreRow(x.to) && strongRow(x) && rows.get(x.from).score.some((v) => v > 1000));
      const k = swap ? rows.get(swap.from).score.findIndex((v) => v > 1000) : 0;
      const factor = swap ? rows.get(swap.to).score[k] / rows.get(swap.from).score[k] : 1;
      worth = known ? known.known + known.strong * factor : full[q.stageId] * factor;
    }
    const share = worth * h.bonusOf(e) / h.goalOf(e);
    assert.ok(share >= h.MARGIN * 0.995, `${e.censusId} quest ${q.stageId}: a full clear with the bonus medals is worth ${share.toFixed(2)} of the top prize`);
    n++;
  }
  assert.ok(n >= 70, `${n} challenges`);
  // I-523: FFRK Warrior of Light, original footage: Shadow LV 25, SCORE 8529
  const wol = (id) => h.scoreAt(rows.get(h.cloneId(4003821, id)), 25) | 0;
  assert.deepStrictEqual([1, 7, 10, 138, 1020, 1021].map(wol), [8529, 42647, 64705, 127941, 64705, 127941]);
  // I-548, Timeless River Sora (EV-0613): original footage, HP bar numbers (HP / 20,000 - 5) and the points of the enemy cards
  const at = (r, k, lv) => h.scoreAt({ ...r, score: r[k] }, lv);
  const bars = {
    4003830: { 'Dual Durandal 3000': 30933, 'Ogre 3000': 24745, 'Ratty Rat Trio 3000': 37121, 'Silver Hammer Frame 3000': 26808, 'Possessors 3000': 32995, 'Wandering Spook 3000': 37121,
      'Thorned Snake 4000': 74995, 'Martial Monkey 4000': 79995, 'Volcanic Lord 4000': 84995, 'Pot Centipede 4000': 69995, 'Flutterings 4000': 79995, 'Ferry Reaper 4000': 79995 },
    // I-549: Boss Xemnas (EV-0563) and Zack B (EV-0585)
    4003828: { 'Eliminator 3000': 24995, 'Volcanic Lord 3000': 37495, 'Blizzard Lord 3000': 32495, 'Thorned Snake 3000': 28995, 'Pot Centipede 3000': 19995, 'Flutterings 3000': 31495 },
    4003829: { 'Ratty Rat Trio 3000': 36995, 'Flutterings 3000': 32995, 'Silver Hammer Frame 3000': 19495, 'Jewel Sorceress 3000': 24995, 'Heat Saber 3000': 22995, 'Ogre 3000': 26995 },
  };
  for (const [id, want] of Object.entries(bars)) {
    const high = items2.get(Number(id)).enemies.filter((x) => x.level >= 3000).map((x) => [rows.get(x.enemyId), x.level]);
    const bar = Object.fromEntries(high.map(([r, lv]) => [`${r.name} ${lv}`, Math.round(at(r, 'hp', lv) / 20000 - 5)]));
    assert.deepStrictEqual(bar, want, `quest ${id}: HP of the original footage`);
    for (const [r, lv] of high) {
      assert.strictEqual(Math.round(h.scoreAt(r, lv)), lv === 3000 ? 9003000 : 12003000, `quest ${id}, ${r.name}: points of the original card`);
      assert.ok(at(r, 'defense', lv) <= 100000 && at(r, 'attack', lv) <= 2600000, `quest ${id}, ${r.name}: DEF and ATK of the original curve`);
    }
  }
  // I-525: every enemy of the old scale in these challenges has exactly its points of the 2021 table
  if (table) for (const id of Object.keys(data('event_config.json').hscOriginalPoints)) {
    const item = items2.get(Number(id)), own = en.filter((e) => e.enemyId >= h.cloneId(Number(id), 0) && e.enemyId <= h.cloneId(Number(id), 99999));
    assert.ok(own.length, `quest ${id} has no rows of its own`);
    // the copy of an original map says where each row comes from (an event row can end with the digits of a base one)
    const source = new Map(((item && item.enemySwaps) || []).map((x) => [x.to, x.from]));
    let exact = 0;
    for (const e of own) {
      const from = source.get(e.enemyId) ?? h.baseIdOf(e.enemyId), src = rows.get(from);
      if (!h.isKnown(from, src, table)) continue;
      assert.deepStrictEqual(e.score.slice(0, 5), table.get(from).score.slice(0, 5), `quest ${id}: ${e.name}`);
      exact++;
    }
    assert.ok(exact, `quest ${id}: no enemy with original points`);
  }
}
console.log('test-hsc-score: OK');
