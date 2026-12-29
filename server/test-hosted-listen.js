'use strict';
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(require.resolve('./server'), 'utf8').split('\n');
// Exercise the exact ownership handoff without loading the title or its protected setup.
const take = re => source.filter(line => re.test(line)).join('\n');
const index = source.findIndex(line => line.startsWith('function start('));
const binding = source.slice(index, source[index + 1].includes('serveGame') ? index + 5 : index + 1).join('\n');
const web = take(/http\.createServer\(handler\('http'\)\)|https\.createServer\($|^      handler\('https'\)$|^    \)[.,].*HTTPS_PORT|^  +\}\)\.on\('error'.*TTP/);
const finish = take(/^  if \(typeof attach .* return;|^  multi\(\)\.startPhoton\(\)/);
function check(hosted) {
  const listeners = [], owned = [];
  const server = { createServer: callback => ({
    callback, on() { return this; }, listen(port) { listeners.push(port); return this; },
  }) };
  const start = new Function('http', 'https', 'handler', 'HTTP_PORT', 'HTTPS_PORT', 'BIND_HOST', 'multi',
    [binding, web, finish, '}', 'return start;'].join('\n'))(
    server, server, role => role, 80, 443, '127.0.0.1', () => ({ startPhoton: () => listeners.push('game') }));
  start(hosted ? (kind, instance) => { owned.push([kind, instance.callback]); } : undefined);
  return { owned, listeners };
}
assert.deepEqual(check(false), { owned: [], listeners: [80, 443, 'game'] });
assert.deepEqual(check(true), { owned: [['http', 'http'], ['https', 'https']], listeners: [] },
  'hosted contexts must hand both original web services to the host without starting independent listeners');
console.log('PASS hosted listener ownership and ordinary standalone startup');
