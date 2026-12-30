// The player's save on disk (I-486): reading a damaged file must never turn into a new player that overwrites it.
//   readSave(file) -> { data, from } with from = 'file' | 'repaired' | 'backup', or { data: null, from: 'none' | 'lost' }
// - 'repaired': a whole save followed by leftovers of an older, longer file (an export over an existing file that the phone did not
//   cut: Android 17, 27-12) is read up to its closing brace;
// - 'backup': the file is empty or cut short: the last whole save (<file>.bak, written at every start and
//   every 5 minutes of play);
// - 'lost': unreadable and no backup: a new player starts. In all three cases the damaged file is kept as <file>.damaged.
'use strict';

const fs = require('fs');

// index after the brace that closes the first top-level object, or -1 (strings and escapes respected)
function endOfObject(text) {
  let i = 0;
  while (i < text.length && /[\s\uFEFF]/.test(text[i])) i++;
  if (text[i] !== '{') return -1;
  for (let depth = 0, inString = false; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

function parseSave(text) {
  const ok = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  try { return { data: ok(JSON.parse(text)), repaired: false }; } catch { /* below */ }
  const end = endOfObject(text);
  if (end < 0) return { data: null, repaired: false };
  try { return { data: ok(JSON.parse(text.slice(0, end).replace(/^\uFEFF/, ''))), repaired: true }; } catch { return { data: null, repaired: false }; }
}

const readText = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// a file that is on the disk for good before it takes its name (I-554: with a rename alone, a phone that switches off can leave
// an empty file under the new name). A storage that does not know fsync is written all the same; any other error leaves the old file
const NO_FSYNC = new Set(['EINVAL', 'ENOSYS', 'ENOTSUP', 'EPERM']);
function writeWhole(file, text, tmp) {
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, text);
    try { fs.fsyncSync(fd); } catch (e) { if (!NO_FSYNC.has(e.code)) throw e; }
  } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}
const writeBackup = (file, text) => writeWhole(file + '.bak', text, file + '.bak.tmp');

// saveWriter(file) -> write(text): the player's save, and its backup every BACKUP_MS (the start of the server wrote the first one)
const BACKUP_MS = 5 * 60000;
function saveWriter(file, now = Date.now) {
  let last = now();
  return (text) => {
    writeWhole(file, text, file + '.tmp');
    const t = now();
    if (t >= last && t - last < BACKUP_MS) return; // a clock set back counts as time passed
    last = t;
    try { writeBackup(file, text); } catch (e) { console.warn(`[save] backup not written: ${e.message}`); }
  };
}

function readSave(file) {
  const text = readText(file);
  const damaged = text !== null;
  if (damaged) {
    const { data, repaired } = parseSave(text);
    if (data) {
      try {
        if (repaired) fs.writeFileSync(file + '.damaged', text);
        writeBackup(file, repaired ? JSON.stringify(data, null, 1) : text);
      } catch (e) { console.warn(`[save] backup not written: ${e.message}`); }
      return { data, from: repaired ? 'repaired' : 'file' };
    }
    fs.writeFileSync(file + '.damaged', text); // on an error here the server stops: better than overwriting the only copy
  }
  // no file at all = a new game: a backup is not used, the player may have asked to start over
  const { data } = damaged ? parseSave(readText(file + '.bak') || '') : { data: null };
  if (data) return { data, from: 'backup' };
  return { data: null, from: damaged ? 'lost' : 'none' };
}

module.exports = { readSave, saveWriter, parseSave, endOfObject };
