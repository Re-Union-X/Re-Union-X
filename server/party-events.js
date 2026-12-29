'use strict';
const stream = require('./party-stream');
const properties = require('./party-properties');

function open(a, join, { hashEntriesRaw, rawInt, alive, deliver, log }) {
  const event = (from, code, data, target) => {
    const raw = { 254: rawInt(from) };
    if (code === 253) { raw[253] = rawInt(target); raw[251] = data; }
    else if (data.length) raw[245] = data;
    return { code, raw };
  };
  // Even a local write must wait for an earlier broadcast still in the other actor's queue.
  const pending = new Map();
  let next = 1;
  a.ordered = (order, from, data, target) => {
    const out = [];
    pending.set(order, { from, change: event(from, 253, data, target) });
    while (pending.has(next)) {
      const item = pending.get(next);
      log('[party-property] room=' + roomId + ' actor=' + a.actor + ' from=' + item.from + ' order=' + next);
      out.push(item.change);
      pending.delete(next++);
    }
    return out;
  };
  const receive = (from, code, data, target, order, channel) => {
    if (code !== 253) return deliver(event(from, code, data, target), channel);
    for (const change of a.ordered(order, from, data, target)) deliver(change);
  };
  a.stream = stream(a, alive, receive, log);
  if (!a.stream) return;
  a.eventForSelf = (...args) => event(a.actor, ...args);
  a.update = properties(a.stream.directory, join, hashEntriesRaw);
  const { roomId, multiStageId } = a.ticket.choice;
  if (require('./party-waiting').role.getStore()) {
    const tag = id => require('node:crypto').createHash('sha256').update(id).digest('hex').slice(0, 16);
    log('[party-pair] actor=' + a.actor + ' room=' + roomId +
      ' launch=' + tag(a.ticket.id) + ' session=' + tag(a.session));
  }
  log('[party-room] actor=' + a.actor + ' room=' + roomId + ' stage=' + multiStageId + ' actors=1,2');
}
function set(a, params, raw) {
  const failure = { rc: -2, dbg: 'Properties changed', params: {} };
  const target = params[253] ?? 0;
  const response = { rc: 0, params: {} };
  const publish = params[250] !== false && (order => {
    if (!a.stream.send(253, raw[251], target, order)) return false;
    response.events = a.ordered(order, a.actor, raw[251], target);
    return true;
  });
  return a.stream?.live() && a.update(target, raw[251], raw[231], publish) ? response : failure;
}
// Explicit actor lists override receiver groups (others, all, or master).
function raise(a, params, raw, channel, tick) {
  const code = params[244], data = raw[245] || Buffer.alloc(0);
  if (!Number.isInteger(code) || code < 0 || code >= 200 || !a.stream) return null;
  const group = params[246] ?? 0, other = 3 - a.actor;
  const targets = params[252] ?? [[other], [1, 2], [1]][group];
  if (!Array.isArray(targets)) return null;
  // send checks the active session itself. A local echo needs its own check.
  const echo = targets.includes(a.actor);
  if (echo && !a.stream.live()) return null;
  if (targets.includes(other)) a.stream.send(code, data, 0, undefined, code === 3 ? channel : undefined, tick);
  return echo ? { echo: a.eventForSelf(code, data) } : null;
}
module.exports = { open, set, raise };
