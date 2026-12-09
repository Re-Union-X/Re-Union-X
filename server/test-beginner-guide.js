// I-192 (user 09-12): the home's Beginner's Guide = our guide (beginner-guide.js) in the Notices page style: an index of the
// 9 parts in order, each part a page with BACK; every line within the Notices length rule.
//   node server/test-beginner-guide.js
'use strict';
const assert = require('assert');
const os = require('os');
const path = require('path');
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-guide-${process.pid}.json`);
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
const { GUIDE } = require('./beginner-guide');
let html = '';
t.respondBeginnerPage({ writeHead() {}, end(b) { html = b.toString('utf8'); } });
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
run('nine_parts_in_order', () => {
  assert.strictEqual(GUIDE.length, 9);
  let at = 0;
  for (const p of GUIDE) { const i = html.indexOf(`<span class="x">${p.title.replace(/'/g, '&#39;')}`); assert.ok(i > at, p.title); at = i; }
});
run('notice_style', () => {
  assert.ok(html.includes('class="back"') && html.includes('<details>') && html.includes('class="k"'));
  assert.ok(!html.includes('Weekly (party)'), 'old missions page');
});
run('short_lines', () => { for (const p of GUIDE) for (const l of p.body) assert.ok(l.length <= 400, l.slice(0, 40)); });
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
