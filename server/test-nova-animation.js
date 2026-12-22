// I-447: the Nova button plays its original explosion (burst 11 = motion 11 / effect 100011), not Thundaga; the pet Blast keeps its own
//   node server/test-nova-animation.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-nova-'));
try {
  for (const f of ['medal', 'burst', 'shuffleskill']) fs.copyFileSync(path.join(__dirname, 'master_data', f + '.json'), path.join(dir, f + '.json'));
  const row = (id) => JSON.parse(fs.readFileSync(path.join(dir, 'burst.json'), 'utf8')).find((b) => b.burstId === id);
  const blast = row(12);
  require('./make-guilt-burst').patch(dir);
  assert.deepStrictEqual([row(11).motionId, row(11).effectId, row(11).hitCount], [11, 100011, 1]);
  assert.deepStrictEqual(require('./make-guilt-burst').patch(dir), [], 'a second run changes nothing');
  assert.deepStrictEqual([row(12).motionId, row(12).effectId], [blast.motionId, blast.effectId], 'pet Blast unchanged');
  assert.deepStrictEqual([blast.motionId, blast.effectId], [10145, 110145]);
  const list = fs.readFileSync(path.join(__dirname, '..', 'recon', 'tools', 'originals.tsv'), 'utf8');
  for (const p of ['lwf/burst/motion/abl_00011/', 'lwf/burst/effect/eff_00011/', 'audio/503000001.akb']) assert.ok(list.includes(`\n${p}\t`), p);
  console.log('OK: Nova animation');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
