'use strict';
const assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const invalid = p => {
  const out = spawnSync(process.execPath, [require.resolve(p), 'invalid-argument'], {
    encoding: 'utf8', timeout: 3000, env: { PATH: process.env.PATH },
  });
  assert.equal(out.status, 1, 'reject invalid game invocation before opening any endpoint');
  assert.equal(out.stdout, '');
  assert.ok(!out.stderr.includes('invalid-argument'));
};
invalid('./hosted');
invalid('./hosted-client');
console.log('PASS both commands reject unexpected arguments without printing input');
