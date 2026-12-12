// I-327 phase 1: the Dark Road data download (dark-resource.js) on a temporary pack (node server/test-dark-resource.js)
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'darkres-'));
process.env.KHUX_DARK_RESOURCE_DIR = path.join(tmp, 'res');
process.env.KHUX_DARK_MASTER_DIR = path.join(tmp, 'master');
const dr = require('./dark-resource');
const B = 'https://h';
assert.strictEqual(dr.revision(), 10, 'no pack: the APK revision');
assert.strictEqual(dr.sizeFor(10, B), 0, 'no pack: nothing to download');
assert.deepStrictEqual(dr.resourceBody(B), { mode: 0, minVersion: 0, versions: [] });
for (const [k, n, len] of [['index', 'misc.png', 5], ['data', 'misc.mp4', 7]]) {
  fs.mkdirSync(path.join(tmp, 'res', '11', k), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'res', '11', k, n), Buffer.alloc(len, 1));
}
assert.strictEqual(dr.revision(), 11, 'the pack on disk');
assert.strictEqual(dr.sizeFor(10, B), 12, 'a fresh Dark save downloads index + data');
assert.strictEqual(dr.sizeFor(11, B), 0, 'up to date');
const r = dr.resourceBody(B);
assert.strictEqual(r.mode, 1);
assert.deepStrictEqual(r.versions[0].index.map((f) => [f.url, f.size]), [['https://h/resource/dark/11/index/misc.png', 5]]);
assert.strictEqual(r.versions[0].data[0].md5, crypto.createHash('md5').update(Buffer.alloc(7, 1)).digest('hex'));
fs.mkdirSync(path.join(tmp, 'master'));
fs.writeFileSync(path.join(tmp, 'master', 'darkMisc.json'), '[{"miscId":1,"value":2}]');
fs.writeFileSync(path.join(tmp, 'master', 'notDark.json'), '[]');
const m = dr.masterIndex(500, B);
assert.deepStrictEqual(Object.keys(m), ['master', 'darkMisc'], 'only dark tables');
assert.strictEqual(m.master.count, 1);
assert.strictEqual(m.darkMisc.url, 'https://h/darkmaster/darkMisc');
// the body decrypts with the listed key to the table
let out = null;
dr.serveMaster({ url: '/darkmaster/darkMisc' }, { writeHead() {}, end(b) { out = b; } });
const d = crypto.createDecipheriv('aes-256-cbc', Buffer.from(m.darkMisc.key, 'utf8'), Buffer.alloc(16));
assert.strictEqual(Buffer.concat([d.update(Buffer.from(out.toString(), 'base64')), d.final()]).toString(), '[{"miscId":1,"value":2}]');
// the KHUX master index lists the Dark tables too: they must be the Dark ones (same url, key, md5), or a KHUX download after the
// Dark one leaves them empty and the next Dark home crashes (phone 12-12: KHUX START then KHDR START, SIGSEGV 0x10 on GLThread)
const sh = dr.sharedEntries(['darkMisc', 'misc', 'darkNone'], 501, B);
assert.deepStrictEqual(Object.keys(sh), ['darkMisc'], 'only the tables the Dark index serves');
assert.deepStrictEqual(sh.darkMisc, dr.masterIndex(501, B).darkMisc, 'the same entry as the Dark index');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('test-dark-resource: OK');
