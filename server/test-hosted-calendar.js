'use strict';
const assert = require('node:assert/strict');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const calendar = require('./hosted-calendar');
function examples() {
  const date = { year: 'numeric', month: '2-digit', day: '2-digit' };
  const time = { ...date, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', weekday: 'short' };
  return [
    ['en-US', { weekday: 'short' }], ['en-CA', date],
    ['en-US', { weekday: 'short', hourCycle: 'h23', hour: 'numeric' }],
    ['en-CA', time], ['en-CA', { ...time, timeZone: 'Asia/Tokyo' }],
  ].flatMap(([locale, options]) => {
    const f = new Intl.DateTimeFormat(locale, { timeZone: 'America/Los_Angeles', ...options });
    return ['2026-03-08T09:59Z', '2026-03-08T10:00Z', '2026-11-01T06:30Z'].map(iso => {
      const d = new Date(iso);
      return [f.format(d), f.formatToParts(d)];
    });
  });
}
if (isMainThread) {
  const w = new Worker(__filename);
  w.on('message', m => {
    if (m.calendar) return calendar.serve(m.calendar);
    assert.deepEqual(m.examples, examples());
    console.log('PASS worker without Intl uses host calendar across stock zones and clock changes');
  });
} else {
  const preserved = Intl;
  calendar.install();
  assert.equal(Intl, preserved);
  delete globalThis.Intl;
  calendar.install();
  assert.throws(() => new Intl.DateTimeFormat('en-US', { timeZone: 'invalid' }).format(new Date()));
  parentPort.postMessage({ examples: examples() });
}
