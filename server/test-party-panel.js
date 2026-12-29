'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = process.env.KHUX_PARTY_DIR = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uc-page-'));
const party = require('./test-fixtures/lobby-party')(root);
const src = fs.readFileSync(require.resolve('./server'), 'utf8');
const begin = src.indexOf('function respondMultiWeb('), end = src.indexOf('function start(', begin);
assert.ok(begin >= 0 && end > begin, 'expected the web handlers before server startup');
const web = src.slice(begin, end);
const s = { event: { eventKey: 'spring' }, row: { multiId: 7 } };
const detail = '/web/multi/event/spring?from=catalog', original = '<body class="hb"><h1>Details</h1></body>';
const deps = { require, multi: () => ({ current: () => s }), multiEvents: () => [s.event], multiPageCtx: () => ({}),
  multiPages: { detailPage: () => original, catalogPage: () => 'catalog' }, withPhone: x => x, withHubBack: x => x };
const handlers = new Function(...Object.keys(deps), web + 'return [respondMultiWeb, respondMultiPost]')(...Object.values(deps));
const server = slot => (url, post = false) => {
  process.env.KHUX_PARTY_SLOT = slot;
  const res = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(b) { this.text = b.toString(); } };
  handlers[+post](res, url);
  return res;
};
async function clocks(expected) {
  const visible = i => {
    try { return !!JSON.parse(fs.readFileSync(path.join(root, 'party-clock-' + i + '.json'))); }
    catch { return false; }
  };
  for (let n = 0; n < 100; n++) {
    if ([0, 1].every(i => visible(i) === expected)) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail(expected ? 'missing paired timing records' : 'timing records survived cancellation');
}
async function check() {
  const host = server('0'), guest = server('1'), generation = 'private-generation';
  party(generation, 3105, false);
  assert.equal(host(detail).text, original);
  party(generation, 3105);
  assert.equal(host('/web/multi').text, 'catalog');
  assert.equal(guest('/web/multi/event/fall').text, original);
  function open(get) {
    const res = get(detail);
    assert.match(res.text, /id="uc-party"/);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.match(res.text, /<\/section>.*<h1>Details<\/h1>/s);
    assert.doesNotMatch(res.text, /<team>|private-generation/);
    return res.text.match(/\/web\/multi\/lobby\/[a-z0-9-]+\//)[0];
  }
  const h = open(host), g = open(guest);
  for (const [path, post] of [['ready', false], ['cancel', false], ['state', true], ['ready?bad', true]])
    assert.notEqual(host(h + path, post).code, 200);
  assert.equal(JSON.parse(host(h + 'ready', true).text).both, false);
  const result = guest(g + 'ready', true);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.doesNotMatch(result.text, /private-generation|attempt|partyApplicantId/);
  assert.deepEqual(JSON.parse(host(h + 'state').text).ready, [true, true]);
  await clocks(true);
  assert.equal(JSON.parse(guest(g + 'cancel', true).text).both, false);
  assert.equal(JSON.parse(host(h + 'state').text).both, false);
  await clocks(false);
  console.log('PASS paired timing exchange leaves the page responsive and cleans up after cancellation');
  s.row.multiId++;
  assert.notEqual(host(h + 'ready', true).code, 200);
  console.log('PASS current event Details and local POST actions');
}
check().finally(() => fs.rmSync(root, { recursive: true, force: true }))
  .catch(e => { console.error(e); process.exitCode = 1; });
