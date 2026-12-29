'use strict';
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { files } = require('./party-waiting');
const { connected, close } = require('./party-launch');

// Only adjacent movement reports in a short burst share a playback clock.
const inBurst = gap => Number.isFinite(gap) && gap > 0 && gap <= 1500;

// Each actor writes its own ordered queue. The recipient removes records after delivery.
module.exports = (a, alive, deliver, log) => {
  if (!connected(a) || !/^[a-f0-9-]{36}$/.test(a.session)) return null;
  const me = a.actor, other = 3 - me, room = a.ticket.choice.roomId;
  const directory = files.file(a.c, 'party-live-' + a.session);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = (from, seq) => path.join(directory, from + '-' + seq + '.json');
  let sent = 0, received = 0, checked = 0;
  let lastInput, lastDelivery, held, heldAt, checkedEarly;
  let checkMs = 0;
  const heartbeat = 500;
  const ms = value => !Number.isFinite(value) ? 'none' : value > 60000 ? 'over' : Math.round(Math.max(0, value));
  const timed = (code, channel) => code === 3 && Number.isInteger(channel) && channel >= 0 && channel <= 255;
  function timing(direction, from, seq, channel, details, duration) {
    log(`[party-timing] ${direction} room=${room} from=${from} seq=${seq} channel=${channel} ` +
      details + ' checkMs=' + ms(duration));
  }
  const trace = (direction, from, code, seq, data) => {
    const digest = createHash('sha256').update(data).digest('hex').slice(0, 16);
    log('[party-event] ' + direction + ' room=' + room + ' from=' + from + ' to=' + (3 - from) +
      ' code=' + code + ' seq=' + seq + ' digest=' + digest);
  };
  const live = () => {
    if (alive() && connected(a)) return true;
    close(a);
    return false;
  };
  function send(code, data, target = 0, order, channel, tick) {
    // The game can send the next datagram while a shared-folder write blocks this handler.
    const input = code === 3 ? { at: performance.now(), channel, tick } : undefined;
    const adjacent = input && lastInput && lastInput.channel === channel;
    const elapsed = adjacent ? input.at - lastInput.at : undefined;
    const packet = adjacent && channel != null && Number.isInteger(tick) && Number.isInteger(lastInput.tick)
      ? (tick - lastInput.tick) >>> 0 : undefined;
    // Zero or backwards ticks fall back to local spacing. Forward idle gaps stay idle.
    const interval = packet > 0 && packet < 0x80000000 ? packet : elapsed;
    const gap = inBurst(interval) ? interval : undefined;
    const measure = timed(code, channel), before = measure && performance.now();
    if (!live()) return false;
    const duration = measure && performance.now() - before;
    const seq = sent + 1;
    if (seq > 256 && fs.existsSync(file(me, seq - 256))) { close(a); return false; }
    try { files.write(file(me, seq), { code, target, order, gap, channel, data: data.toString('base64') }); }
    catch { close(a); return false; }
    lastInput = input;
    sent = seq;
    trace('tx', me, code, seq, data);
    if (measure) timing('tx', me, seq, channel,
      `packetMs=${ms(packet)} handlerMs=${ms(elapsed)} gapMs=${ms(gap)}`, duration);
    return true;
  }
  // A ready row always checks the room after reading it. Only idle and
  // deferred polls need a separate heartbeat.
  function validate() {
    const start = performance.now();
    if (!live()) return false;
    checkMs = performance.now() - start;
    checked = Date.now();
    return true;
  }
  function checkIdle() {
    if (Date.now() - checked > heartbeat) validate();
  }
  function poll() {
    try {
      for (let i = 0; i < 32; i++) {
        const seq = received + 1, next = file(other, seq), row = held || files.read(next);
        if (!row) return checkIdle();
        const { code, target } = row;
        if (!Number.isInteger(code) || code < 0 || (code >= 200 && code !== 253) ||
            ![0, 1, 2].includes(target) || typeof row.data !== 'string') { close(a); return; }
        // Leave this row at the head so a later property cannot overtake it.
        const due = code === 3 && lastDelivery != null && inBurst(row.gap) ? lastDelivery + row.gap : undefined;
        const ready = code === 3 && performance.now();
        if (due != null && ready < due) {
          if (!held) { heldAt = ready; checkedEarly = false; }
          held = row;
          // Allow one poll to start the full check just before the deadline.
          const dueSoon = i === 0 && !checkedEarly && due - ready <= Math.min(checkMs, heartbeat);
          if (dueSoon) checkedEarly = true;
          else if (Date.now() - checked <= heartbeat) return;
        }
        const wait = held ? ready - heldAt : 0;
        if (!validate()) return;
        // An early finish grants nothing on the next poll. Always check again.
        if (due != null && performance.now() < due) return;
        held = undefined;
        const data = Buffer.from(row.data, 'base64');
        lastDelivery = code === 3 ? performance.now() : undefined;
        deliver(other, code, data, target, row.order, row.channel);
        received = seq;
        trace('rx', other, code, seq, data);
        if (timed(code, row.channel)) timing('rx', other, seq, row.channel,
          `holdMs=${ms(wait)} lateMs=${ms(lastDelivery - due)}`, checkMs);
        files.remove(next);
      }
    } catch { close(a); }
  }
  const timer = setInterval(poll, 25);
  timer.unref();
  function stop() {
    clearInterval(timer);
    held = undefined;
    try {
      for (const name of fs.readdirSync(directory)) {
        if (/^([12]-\d+|properties)\.json$/.test(name)) files.remove(path.join(directory, name));
      }
      fs.rmdirSync(directory);
    } catch { /* The other side may already have removed this session. */ }
  }
  return { send, stop, directory, live };
};
