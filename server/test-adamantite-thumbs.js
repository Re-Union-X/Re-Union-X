// I-413 (trusted report 09-12): the Adamantite Ore Challenge quests are on original maps (make-special.js donorStages); their
// quest-list thumbnail must be the icon of the room of that map (the import report's room code), not a lookup of the map name.
//   node server/test-adamantite-thumbs.js [master folder]
'use strict';
const assert = require('assert');
const path = require('path');

const dir = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const ms = require('./make-special');
const src = ms.readDonorStages();
if (!src) { console.log('skip: private donor extract not readable'); process.exit(0); }
const f = ms.defaultThumbOf();
const stage = require(path.join(dir, 'stage.json'));
const sp = require('./game_data/special.json');
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

run('room_icon_per_quest', () => {
  const bad = [];
  let n = 0;
  for (const e of (sp.entries || [])) {
    if (!/^adamantite/.test(e.key || '')) continue;
    for (const s of e.stages) {
      const rep = src.report.stages.find((x) => x.stageId === s.mapKey);
      const row = stage.find((r) => r.stageId === s.stageId);
      if (!rep || !row) continue;
      n++;
      const want = f.room(rep.rooms[0], row.worldId);
      if (want !== null && row.thumbId !== want) bad.push(`${s.stageId} ${rep.rooms[0]} ${row.thumbId}!=${want}`);
    }
  }
  assert.ok(n >= 40, `${n} quests`);
  assert.deepStrictEqual(bad, []);
});
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
