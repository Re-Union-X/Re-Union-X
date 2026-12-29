'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm');
const root = '/web/multi/lobby/sample/';
const html = require('./party-panel')(root);
const elements = {}, requests = [];
let poll, state = { party: '<Maple>', names: ['A', '<script>'], slot: 0, ready: [false, false], both: false };
const context = {
  document: { getElementById: id => elements[id] ??= { setAttribute() {} } },
  setTimeout: fn => { poll = fn; }, clearTimeout() {},
  fetch: async (url, options) => {
    requests.push([url, options.method, options.cache]);
    return { ok: !!state, json: () => structuredClone(state) };
  },
};
const tick = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  vm.runInNewContext(html.match(/<script>(.+)<\/script>/s)[1], context);
  await tick();
  const button = elements['uc-action'], hint = elements['uc-hint'];
  assert.equal(elements['uc-party-name'].textContent, '<Maple>');
  assert.match(elements['uc-host'].textContent, /Host.*A.*Waiting/);
  assert.match(elements['uc-guest'].textContent, /Guest.*<script>.*Waiting/);
  assert.equal(button.textContent, 'Ready');
  assert.match(hint.textContent, /Begin Now only/);
  state.ready[0] = true;
  button.onclick(); await tick();
  assert.equal(button.textContent, 'Cancel');
  state.ready[1] = state.both = true;
  poll(); await tick();
  assert.match(hint.textContent, /Close Details.*Begin.*Host.*Begin Now.*guest.*10 seconds/);
  state = null;
  button.onclick(); await tick();
  assert.equal(button.disabled, true);
  assert.deepEqual(requests, ['state', 'ready', 'state', 'cancel'].map(action =>
    [root + action, action === 'state' ? 'GET' : 'POST', 'no-store']));
  assert.doesNotMatch(html, /innerHTML/);
  console.log('PASS Party panel refresh and actions');
})().catch(e => { console.error(e); process.exitCode = 1; });
