'use strict';
const { randomUUID } = require('node:crypto');
const lobby = require('./party-lobby');
const panel = require('./party-panel');
const pages = new Map();
function current(multi) { try { return multi().current(); } catch { return null; } }
function detail(multi, key, html) {
  const s = lobby.state(current(multi));
  if (!s || key !== s.scope.eventKey) return html;
  const base = '/web/multi/lobby/' + randomUUID() + '/';
  pages.set(s.slot, { base, scope: s.scope });
  return html.replace(/<body\b[^>]*>/i, body => body + panel(base));
}
function respond(res, multi, url, post) {
  const send = (code, data = {}) => {
    const b = Buffer.from(JSON.stringify(data));
    res.writeHead(code, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'Content-Length': b.length });
    res.end(b);
  };
  const event = current(multi), s = lobby.state(event), page = s && pages.get(s.slot);
  if (!page || !url.startsWith(page.base) || !lobby.same(s.scope, page.scope)) return send(409);
  const action = url.slice(page.base.length);
  if (post ? !['ready', 'cancel'].includes(action) : action !== 'state') return send(404);
  let result;
  try { result = post ? lobby.change(event, page.scope, action) : s; }
  catch { return send(503); }
  if (!result || !lobby.same(result.scope, page.scope)) return send(409);
  const { pair, slot, both, attempts } = result, ready = attempts.map(Boolean);
  if (post) require('./hosted-record').print('[party-lobby] slot=%s action=%s multi=%d ready=%s', slot, action, s.scope.multiId, ready.map(Number).join(''));
  send(200, { slot: Number(slot), both, ready, party: String(pair.party.name || ''),
    names: pair.users.map(u => String(u.userName || 'Player')) });
  if (!require('./hosted-record').hosted) require('./party-sync').observe(result);
}
module.exports = { detail, respond };
