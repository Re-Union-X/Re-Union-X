'use strict';
const fs = require('node:fs'), path = require('node:path');
const { files } = require('./party-waiting');

// Writers run in separate game threads. Retry short contention, but do not wait
// indefinitely for an abandoned session lock.
function acquire(lock) {
  const wait = new Int32Array(new SharedArrayBuffer(4)), deadline = Date.now() + 2000;
  for (;;) {
    try { fs.writeFileSync(lock, '', { flag: 'wx' }); return true; }
    catch (e) { if (e.code !== 'EEXIST' || Date.now() >= deadline) return false; }
    Atomics.wait(wait, 0, 0, 5);
  }
}

// One sequence covers broadcasts for the room and its actors. Failed comparisons
// and private updates consume no sequence, so neither reader waits on a gap.
module.exports = (directory, join, hashEntriesRaw) => {
  const entries = raw => hashEntriesRaw(raw).map(e => [String(e.k), e.val.toString('base64')]);
  const initial = new Map([[0, entries(join[248])]]);
  for (const { k, val } of hashEntriesRaw(join[249])) initial.set(k, entries(val));
  const file = path.join(directory, 'properties.json'), lock = file + '.lock';
  return (target, update, expected, publish) => {
    if (!initial.has(target) || update?.[0] !== 0x68 || (expected && expected[0] !== 0x68)) return false;
    if (!acquire(lock)) return false;
    try {
      const ledger = files.read(file) || { order: 0, targets: {} };
      const state = new Map(ledger.targets[target] || initial.get(target));
      if (expected && entries(expected).some(([k, v]) => state.get(k) !== v)) return false;
      for (const [k, v] of entries(update)) state.set(k, v);
      ledger.targets[target] = [...state];
      if (publish) ledger.order++;
      files.write(file, ledger);
      return !publish || publish(ledger.order);
    } finally { files.remove(lock); }
  };
};
