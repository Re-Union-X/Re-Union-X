// I-463: the drops of the Special quests are paid from game_data/stage_poi.json, written by the map generator
// (gen_story_maps.py), not from the reward rows alone. A change of make-special.js that moves or adds drop rows without
// a new generation of the maps leaves the old rows there (EXP Medals III kept 1★ / 3★ / 5★; the weekend Kupo quests
// pointed at Medals). Local data (not versioned): skipped without it.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'game_data');
const files = ['special_maps.json', 'stage_poi.json', 'special.json'].map((f) => path.join(dir, f));
if (!files.every((f) => fs.existsSync(f))) { console.log('test-special-poi: skipped, no game_data'); process.exit(0); }
const [maps, poi] = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const setOf = (list) => [...new Set(list)].filter((r) => r > 1).sort((a, b) => a - b).join(',');
const wrong = [];
for (const m of maps) {
  const p = poi[m.stageId];
  if (!p) { wrong.push(`${m.stageId} has no map entry`); continue; }
  const want = setOf(m.enemies.flat().map((e) => e.reward)), got = setOf(p.enemies.map((e) => e.reward).filter((r) => r !== m.targetReward));
  const extra = got.split(',').filter((r) => r && !want.split(',').includes(r));
  const missing = want.split(',').filter((r) => r && !p.enemies.some((e) => e.reward === Number(r)));
  if (extra.length || missing.length) wrong.push(`${m.stageId} «${m.name}»: maps ${want} / stage_poi ${got}`);
}
assert.deepStrictEqual(wrong, [], `generate the Special maps again (gen_story_maps.py):\n${wrong.join('\n')}`);
console.log(`test-special-poi: OK (${maps.length} quests)`);
