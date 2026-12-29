'use strict';
const { MessageChannel, parentPort, receiveMessageOnPort } = require('node:worker_threads');

// The embedded runtime provides the game's date formatter only in its main
// context. Keep the synchronous stock calendar calls, including daylight time.
function install() {
  if (typeof globalThis.Intl?.DateTimeFormat === 'function') return;
  function DateTimeFormat(locale, options) {
    function request(value, parts) {
      const { port1, port2 } = new MessageChannel();
      const signal = new Int32Array(new SharedArrayBuffer(4));
      try {
        parentPort.postMessage({ calendar: { locale, options, date: Number(value), parts,
          reply: port2, signal } }, [port2]);
        Atomics.wait(signal, 0, 0, 5000);
        const result = receiveMessageOnPort(port1)?.message;
        if (result == null) throw Error('Host calendar unavailable');
        return result;
      } finally { port1.close(); }
    }
    this.format = value => request(value, false);
    this.formatToParts = value => request(value, true);
  }
  globalThis.Intl = { ...globalThis.Intl, DateTimeFormat };
}
function serve({ locale, options, date, parts, reply, signal }) {
  try {
    if (!['en-US', 'en-CA'].includes(locale) ||
        !['America/Los_Angeles', 'Asia/Tokyo'].includes(options.timeZone)) return;
    const f = new Intl.DateTimeFormat(locale, options);
    const d = new Date(date);
    reply.postMessage(parts ? f.formatToParts(d) : f.format(d));
  } catch { /* Signal failure without returning runtime details. */ }
  finally {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
    reply.close();
  }
}
module.exports = { install, serve };
