// I-486: a damaged save never becomes a new player (node server/test-save-file.js)
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { readSave, saveWriter } = require('./save-file');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-save-'));
const file = path.join(dir, 'player.json');
const player = { name: 'Ro}xas "{', created: true, tutorialPhase: 995, lux: 1234567, note: 'back\\slash " é ★' };
const good = JSON.stringify(player, null, 1);
const older = JSON.stringify({ name: 'Old', filler: 'x'.repeat(5000) }, null, 1);

try {
  assert.deepStrictEqual(readSave(file), { data: null, from: 'none' }, 'no file: a new game');
  // the damage of the report: a shorter save written over a longer one
  const mixed = good + older.slice(good.length);
  fs.writeFileSync(file, mixed);
  let r = readSave(file);
  assert.strictEqual(r.from, 'repaired');
  assert.deepStrictEqual(r.data, player);
  assert.strictEqual(fs.readFileSync(file + '.damaged', 'utf8'), mixed, 'the damaged file is kept');
  // a good save, then the file cut short, empty, or full of zeros: the backup of the last start
  fs.writeFileSync(file, good);
  assert.strictEqual(readSave(file).from, 'file');
  for (const bad of [good.slice(0, 40), '', '\0'.repeat(100), '[1]', 'null']) {
    fs.writeFileSync(file, bad);
    r = readSave(file);
    assert.strictEqual(r.from, 'backup', JSON.stringify(bad.slice(0, 10)));
    assert.deepStrictEqual(r.data, player);
    assert.strictEqual(fs.readFileSync(file + '.damaged', 'utf8'), bad);
  }
  // the save deleted on purpose: a new game, not the backup
  fs.rmSync(file);
  assert.deepStrictEqual(readSave(file), { data: null, from: 'none' });
  // I-554: a phone that switches off by itself. Every save is on the disk before it takes the name of the old one
  const order = [], real = {};
  for (const f of ['fsyncSync', 'renameSync']) { real[f] = fs[f]; fs[f] = (...a) => { order.push(f); return real[f](...a); }; }
  let t = 1000000;
  const write = saveWriter(file, () => t);
  const at = (lux) => JSON.stringify({ ...player, lux }, null, 1);
  const bak = () => JSON.parse(fs.readFileSync(file + '.bak', 'utf8')).lux;
  try {
    fs.writeFileSync(file, at(1));
    readSave(file); // the start of the server: backup of 1
    order.length = 0;
    write(at(2));
    assert.deepStrictEqual(order.slice(0, 2), ['fsyncSync', 'renameSync'], 'on the disk first, then the rename');
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).lux, 2);
    assert.strictEqual(bak(), 1, 'the backup is not written at every save');
    // the backup follows the session: hours of play are never one empty file away
    t += 5 * 60000;
    write(at(3));
    assert.strictEqual(bak(), 3, 'backup renewed after 5 minutes');
    t += 60000;
    write(at(4));
    assert.strictEqual(bak(), 3);
    fs.writeFileSync(file, '');
    r = readSave(file);
    assert.deepStrictEqual([r.from, r.data.lux], ['backup', 3]);
    // a full disk: the save before it stays whole
    fs.writeFileSync(file, at(5));
    fs.fsyncSync = () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); };
    assert.throws(() => write(at(6)), /full/);
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).lux, 5);
    // a storage without fsync still saves
    fs.fsyncSync = () => { throw Object.assign(new Error('no'), { code: 'EINVAL' }); };
    write(at(7));
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).lux, 7);
    // a backup that cannot be written never stops the game
    fs.fsyncSync = real.fsyncSync;
    fs.renameSync = (a, b) => { if (b.endsWith('.bak')) throw new Error('refused'); return real.renameSync(a, b); };
    t += 5 * 60000;
    write(at(8));
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).lux, 8);
  } finally { Object.assign(fs, real); }
  fs.rmSync(file + '.bak', { force: true });
  // unreadable and no backup
  fs.writeFileSync(file, 'garbage');
  assert.strictEqual(readSave(file).from, 'lost');
  assert.strictEqual(fs.readFileSync(file + '.damaged', 'utf8'), 'garbage');
  // the real server starts with the repaired player
  fs.writeFileSync(file, mixed);
  const run = spawnSync(process.execPath, ['-e', "require('./server.js'); setTimeout(() => process.exit(0), 50)"],
    { cwd: __dirname, env: { ...process.env, KHUX_SAVE: file }, encoding: 'utf8' });
  assert.match(run.stdout, /\[save\].*1234567 Lux/, 'the server loads the player: ' + (run.stdout + run.stderr).slice(-400));
  console.log('test-save-file: OK');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
