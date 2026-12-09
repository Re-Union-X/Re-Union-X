// I-192 (user 09-12): the home's Beginner's Guide: a welcome, 4 first steps, banner tiles, short pages with BACK; its pictures
// only from the IMAGES whitelist.
//   node server/test-beginner-guide.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-guide-${process.pid}.json`);
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
const g = require('./beginner-guide');
const call = (fn, ...a) => { const r = { code: 200 }; fn({ writeHead(c) { r.code = c; }, end(b) { r.body = b; } }, ...a); return r; };
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const html = call(t.respondBeginnerPage).body.toString('utf8');
run('layout', () => {
  assert.ok(html.includes('Welcome, Keyblade wielder!'));
  assert.strictEqual((html.match(/class="step"/g) || []).length, 4);
  assert.strictEqual((html.match(/class="tile"/g) || []).length, g.TILES.length);
  assert.strictEqual((html.match(/class="back"/g) || []).length, g.STEPS.length + g.TILES.length);
});
run('phone_layout', () => {
  // user 09-12: on a phone (landscape frame ~640 x 320, phone-css.js PHONE_MQ) the guide was too big: a compact layout
  const { PHONE_MQ } = require('./phone-css');
  assert.ok(html.includes(`@media ${PHONE_MQ}{`), 'phone media query');
  // the narrow-portrait rule must not hit the landscape phone frame (it stacked everything in one column)
  assert.ok(!/@media \(max-width:760px\)\{/.test(html), 'narrow rule limited to tall frames');
  // its own phone layout is marked as such: withPhone (zoom 0.7 of the other pages) leaves it as it is, no double reduction
  assert.strictEqual(require('./phone-css').withPhone(html), html, 'withPhone adds nothing');
  assert.ok(/withPhone\(require\('\.\/beginner-guide'\)/.test(require('fs').readFileSync(require('path').join(__dirname, 'server.js'), 'utf8')), 'served through withPhone');
});
run('no_picture_twice_on_a_page', () => {
  for (const page of html.split('<div class="page"').slice(1)) {
    const srcs = (page.match(/src="[^"]+"/g) || []);
    assert.strictEqual(new Set(srcs).size, srcs.length, page.slice(0, 40));
  }
});
run('pictures_exist', () => {
  for (const [k, f] of Object.entries(g.IMAGES)) assert.ok(fs.existsSync(g.imageFile(k)), `${k} ${f}`);
  for (const n of g.TUTORIALS) assert.ok(fs.existsSync(g.imageFile('t' + n)), `tutorial ${n} (recon/tools/make_guide_images.py)`);
  assert.ok(html.includes('class="pics"') && html.includes('Attributes') === false, 'tutorial pictures shown');
});
run('image_route', () => {
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/sora.png').code, 200);
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/nope.png').code, 404);
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/t10.jpg').code, 200);
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/t10.png').code, 404);
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/t3.jpg').code, 404);
  assert.strictEqual(call(t.respondBeginnerImg, '/web/beginner/img/..%2Fsave.png').code, 404);
});
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
