'use strict';
const fs = require('node:fs');
const { randomUUID, createHash } = require('node:crypto');

function read(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { raids: {}, profiles: {}, sequence: 0 };
  }
}

// Prepare the worker's own profile before publishing the new encounter. The
// atomic journal rename commits both. Finish any interrupted rename before
// either server loads a character, even if the next run uses fresh Party files.
function fingerprint(path) {
  const stat = fs.lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected an isolated character file');
  return createHash('sha256').update(fs.readFileSync(path)).digest('hex');
}

function recover(file, profiles) {
  const state = read(file);
  if (!state.raids || !state.profiles || !Number.isSafeInteger(state.sequence)) throw Error('Unexpected raid journal');
  if (!state.pending) return;
  const { id, receipt, previous, draft } = state.pending;
  if (![1, 2].includes(id) || typeof receipt !== 'string' || !/^[0-9a-f-]{36}$/.test(receipt))
    throw Error('Unexpected raid transaction');
  const target = profiles[id - 1], prepared = target + '.raid-next-' + receipt;
  if (!fs.existsSync(prepared)) return;
  if (fingerprint(prepared) !== draft || read(prepared).raid?.receipt !== receipt || fingerprint(target) !== previous)
    throw Error('Raid recovery requires the original character and prepared save');
  fs.renameSync(prepared, target);
}

function hosted(profiles) {
  const file = profiles[0] + '.raids.json';
  recover(file, profiles);
  const characters = profiles.map(path => read(path).raid?.character || randomUUID());
  return { file, characters, run: randomUUID(), lock: new Int32Array(new SharedArrayBuffer(4)) };
}

// Only the two synchronous web workers enter this section. No network
// operations or callbacks to the other player are needed while holding it.
function update({ file, lock, id, save }, player, action) {
  const until = Date.now() + 5000;
  while (Atomics.compareExchange(lock, 0, 0, id) !== 0) {
    const left = until - Date.now();
    if (left <= 0) throw Error('Raid update timed out');
    Atomics.wait(lock, 0, Atomics.load(lock, 0), Math.min(left, 50));
  }
  let original, committed = false;
  try {
    const state = read(file);
    original = structuredClone(player);
    delete state.pending;
    const previous = JSON.stringify(state);
    const result = action(state);
    if (previous === JSON.stringify(state)) return result;
    let prepared;
    if (save) {
      const receipt = randomUUID();
      prepared = save + '.raid-next-' + receipt;
      player.raid.receipt = receipt;
      fs.writeFileSync(prepared, JSON.stringify(player), { mode: 0o600, flag: 'wx' });
      state.pending = { id, receipt, previous: fingerprint(save), draft: fingerprint(prepared) };
    }
    const temp = file + '.' + randomUUID();
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
    committed = true;
    if (save) fs.renameSync(prepared, save);
    return result;
  } catch (error) {
    if (committed) {
      // The next host must finish recovery before a later write can discard
      // this receipt. A worker exit also stops its sibling via hosted.js.
      if (require('node:worker_threads').workerData?.hostedPlayer) process.exit(1);
    } else if (original) {
      for (const field of Object.keys(player)) delete player[field];
      Object.assign(player, original);
    }
    throw error;
  } finally {
    Atomics.store(lock, 0, 0);
    Atomics.notify(lock, 0);
  }
}
module.exports = { hosted, update };
