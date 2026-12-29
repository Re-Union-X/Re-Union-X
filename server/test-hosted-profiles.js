'use strict';
const fs = require('node:fs'), assert = require('node:assert/strict'), path = require('node:path');
const prepare = require('./hosted-profiles');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hosted-setup-'));
const state = path.join(dir, 'game');
try {
  const profiles = ['a', 'b'].map(name => path.join(dir, name));
  const [a, b] = profiles;
  fs.writeFileSync(a, '{"multiRoomSeq":1}');
  assert.throws(() => prepare({ state, profiles: [a, a] }), 'each player needs a distinct existing test profile');
  assert.throws(() => prepare({ state, profiles }));
  fs.writeFileSync(b, '{}');
  assert.throws(() => prepare({ state, profiles }));
  fs.writeFileSync(b, '{"multiRoomSeq":2}');
  assert.equal(fs.existsSync(state), false);
  const env = prepare({ state, profiles });
  assert.deepEqual(env.map(e => e.KHUX_SAVE), profiles);
  assert.deepEqual(env.map(e => e.KHUX_PARTY_SLOT), ['0', '1']);
  assert.equal(env[0].KHUX_PARTY_DIR, env[1].KHUX_PARTY_DIR);
  assert.notEqual(env[0].KHUX_LOG_DIR, env[1].KHUX_LOG_DIR);
  assert.throws(() => prepare({ state, profiles }));
  assert.equal(fs.readFileSync(a, 'utf8'), '{"multiRoomSeq":1}');
  console.log('PASS isolated pre-existing saves, per-player logs and fresh host state');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
