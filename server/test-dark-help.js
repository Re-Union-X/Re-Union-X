// I-327: Dark Road «How to Play» files (dark-help.js) on a fake folder (node server/test-dark-help.js)
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'darkhelp-'));
process.env.KHUX_DARK_HELP_DIR = tmp;
const h = require('./dark-help');
assert.strictEqual(h.available(), false, 'no files: darkHelp stays empty');
fs.mkdirSync(path.join(tmp, 'img')); fs.mkdirSync(path.join(tmp, 'css'));
fs.writeFileSync(path.join(tmp, 'dr_howtoplay.html'), '<html></html>');
fs.writeFileSync(path.join(tmp, 'img', 'DR_N_01.png'), 'x'); fs.writeFileSync(path.join(tmp, 'css', 'help.css'), 'x');
assert.strictEqual(h.available(), true);
assert.strictEqual(h.file('/web/darkhelp/dr_howtoplay.html').type, 'text/html; charset=utf-8');
assert.strictEqual(h.file('/web/darkhelp/img/DR_N_01.png?x=1').type, 'image/png');
assert.strictEqual(h.file('/web/darkhelp/css/help.css').type, 'text/css; charset=utf-8');
for (const bad of ['/web/darkhelp/../server.js', '/web/darkhelp/img/../../x.png', '/web/darkhelp/other.html', '/web/darkhelp/img/none.png'])
  assert.strictEqual(h.file(bad), null, bad);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('test-dark-help: OK');
