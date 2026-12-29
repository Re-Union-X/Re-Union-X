'use strict';
const key = value => JSON.stringify([value.scope.generation, ...value.attempts]);

// The guest sends and receives. The host reads and replies in its own clock.
function correction(a, now = Date.now()) {
  if (a.c.slot !== '1') return { reason: 'host' };
  const current = key(a.ticket);
  let low = -Infinity, high = Infinity;
  for (const sample of Array.isArray(a.sample) ? a.sample : [a.sample]) {
    if (!sample || sample.key !== current) continue;
    const { sent, read, reply, received } = sample;
    if (![sent, read, reply, received].every(Number.isSafeInteger) ||
        received < sent || received - sent > 1000 || reply < read ||
        now < received || now - received > 30000) continue;
    // Nonnegative transit times bound host minus guest even with asymmetric I/O.
    const min = reply - received, max = read - sent;
    if (min > max || min < -1000 || max > 1000) continue;
    low = Math.max(low, min);
    high = Math.min(high, max);
  }
  if (!Number.isFinite(low)) return { reason: 'no-sample' };
  if (low > high) return { reason: 'ambiguous' };
  const adjust = Math.round((low + high) / 2), radius = Math.ceil((high - low) / 2);
  // Keep the full uncertainty interval closer to the midpoint than to zero.
  if (radius > 100) return { radius, reason: 'wide' };
  if (Math.abs(adjust) <= 2 * radius) return { radius, reason: 'ambiguous' };
  return { adjust, radius, reason: 'sample' };
}

const io = require('node:fs/promises'), { setTimeout: pause } = require('node:timers/promises');
const { config, files } = require('./party-waiting');
const runs = new Map();
async function exchange(run) {
  const { c, id, samples, stop } = run, guest = c.slot === '1';
  const file = slot => files.file(c, 'party-clock-' + slot + '.json');
  const own = file(c.slot), peer = file(guest ? '0' : '1'), tmp = own + '.' + process.pid + '.tmp';
  let sent, wrote = false;
  async function publish(data) {
    try {
      await io.writeFile(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
      await io.rename(tmp, own);
      wrote = true;
    } catch (e) {
      if (e.code !== 'EEXIST') await io.unlink(tmp).catch(() => {});
      throw e;
    }
  }
  try {
    for (let i = 0; i < 120 && !stop.signal.aborted && Date.now() - run.start < 4500; i++) {
      if (guest && (sent == null || Date.now() - sent > 750)) {
        sent = Date.now();
        await publish({ key: id, sent });
      }
      let row;
      try { row = JSON.parse(await io.readFile(peer, 'utf8')); } catch { /* peer may be absent */ }
      const now = Date.now();
      if (stop.signal.aborted) return;
      if (row?.key === id && Number.isSafeInteger(row.sent)) {
        if (guest && sent === row.sent) {
          samples.push({ key: id, sent, read: row.read, reply: row.reply, received: now });
          if (samples.length === 8) return;
          sent = undefined;
        } else if (!guest && sent !== row.sent && Math.abs(now - row.sent) <= 2000) {
          sent = row.sent;
          await publish({ key: id, sent, read: now, reply: Date.now() });
        }
      }
      await pause(25, null, { signal: stop.signal, ref: false });
    }
  } finally {
    if (wrote) await io.unlink(own).catch(() => {});
  }
}

// Respond to Details first. Never overlap two file owners for the same slot.
function observe(state) {
  const c = config();
  if (!c) return;
  const old = runs.get(c.slot), id = state.both && key(state), start = Date.now();
  if (old?.id === id && old.c.directory === c.directory && start - old.start < 15000) return;
  old?.stop.abort();
  if (!id) return;
  const run = { c, id, start, samples: [], stop: new AbortController() };
  runs.set(c.slot, run);
  run.done = Promise.resolve(old?.done).then(() => exchange(run)).catch(() => {});
}

function take(c, ticket) {
  const run = runs.get(c.slot);
  if (!run || run.c.directory !== c.directory) return;
  run.stop.abort();
  if (ticket && c.slot === '1' && run.id === key(ticket)) return run.samples.slice();
}
module.exports = { correction, observe, take };
