// I-541: no enemy of a served event or Special quest stands below the first level of its own row. The client extends the line of the
// first two knots backwards, so a row that starts at LV 500 has negative HP at LV 130: the enemy dies as soon as the battle begins
// («Winning Streak: Beginner #5», player report 28-12-2026).
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => { const p = path.join(__dirname, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };

// HP at a level as the client reads it (make-enemy-oltre.js: segment of the level, linear, extrapolated outside the knots)
function hpAt(row, lv) {
  const n = row.validGrowth, b = row.baseLv, h = row.hp;
  if (n < 2) return h[0];
  let i = 0;
  while (i < n - 2 && lv > b[i + 1]) i++;
  return h[i] + (h[i + 1] - h[i]) * (lv - b[i]) / (b[i + 1] - b[i]);
}
const membersOf = (m) => [
  ...(m.targetId ? [{ enemyId: m.targetId, name: m.target, level: m.level }] : []),
  ...[...(m.targetWith || []), ...(m.enemies || []).flat(), ...(m.areas || []).flatMap((a) => (a.enemies || []).flat())]
    .map((x) => ({ enemyId: x.enemyId, name: x.name, level: x.level || m.level }))];
const deadAtStart = (maps, rowOf) => maps.flatMap((m) => membersOf(m).filter((x) => { const r = rowOf(x.enemyId); return r && x.level && hpAt(r, x.level) <= 0; })
  .map((x) => `${m.stageId} ${x.name || ''} ${x.enemyId} LV ${x.level}`));

const row = { enemyId: 7, validGrowth: 3, baseLv: [500, 800, 9999], hp: [1000000, 10000000, 99000000] };
assert.ok(hpAt(row, 130) < 0 && hpAt(row, 500) === 1000000 && hpAt(row, 800) === 10000000);
const rowOf7 = (id) => (id === 7 ? row : null);
assert.deepStrictEqual(deadAtStart([{ stageId: 1, level: 130, target: 'T', targetId: 7 }, { stageId: 2, level: 600, enemies: [[{ enemyId: 7 }]] }], rowOf7), ['1 T 7 LV 130']);
assert.strictEqual(deadAtStart([{ stageId: 3, level: 600, enemies: [{ enemyId: 7, level: 130 }] }], rowOf7).length, 1, 'the level of the member wins');

const enemies = read('master_data/enemy.json');
if (!enemies) console.log('test-enemy-levels: no master here, only the rule checked');
else {
  const byId = new Map((Array.isArray(enemies) ? enemies : Object.values(enemies)).map((e) => [e.enemyId, e]));
  let n = 0;
  for (const f of ['event_gen_maps', 'event_maps', 'special_maps', 'special_donor_maps']) {
    const d = read(`game_data/${f}.json`), maps = Array.isArray(d) ? d : (d && (d.items || d.maps)) || [];
    n += maps.length;
    assert.deepStrictEqual(deadAtStart(maps, (id) => byId.get(id)), [], `${f}: enemies with no HP at their level`);
  }
  console.log(`test-enemy-levels: OK (${n} maps)`);
}
