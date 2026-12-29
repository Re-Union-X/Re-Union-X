'use strict';
const { randomUUID } = require('node:crypto');
const { config, files } = require('./party-waiting');
const { view } = require('./party-pair-view');
const record = (c, slot) => files.file(c, 'party-ready-' + slot + '.json');
const same = (scope, other) => Object.keys(scope).every(key => scope[key] === other?.[key]);
const positive = n => Number.isSafeInteger(n) && n > 0;

function state(current, env = {}, now = Date.now()) {
  const c = config(env), pair = c && view(c);
  const application = pair?.users[1].partyApplicantId, generation = pair?.generation;
  const multiId = current?.row?.multiId, eventKey = current?.event?.eventKey;
  if (!positive(application) || !positive(pair?.party.partyId) || typeof generation !== 'string' ||
      !positive(multiId) || typeof eventKey !== 'string' || !/^[\w-]{1,128} *$/.test(eventKey)) return null;
  const scope = { generation, application, multiId, eventKey };
  const attempts = ['0', '1'].map(slot => {
    const r = files.read(record(c, slot));
    if (!same(scope, r) || r.slot !== slot || !Number.isSafeInteger(r.at) ||
        r.at > now || now - r.at >= 180000 || typeof r.attempt !== 'string') return null;
    return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(r.attempt) ? r.attempt : null;
  });
  return { slot: c.slot, scope, pair, attempts,
    both: attempts.every(Boolean) && attempts[0] !== attempts[1] };
}

// The page that sent the action must still describe this membership and banner.
function change(current, expected, action, env = {}, now = Date.now()) {
  const s = state(current, env, now);
  if (!s || !same(s.scope, expected)) return null;
  const file = record(config(env), s.slot);
  if (action === 'ready')
    files.write(file, { ...s.scope, slot: s.slot, attempt: randomUUID(), at: now });
  else if (action === 'cancel') {
    if (s.attempts[s.slot]) files.remove(file);
  } else return null;
  return state(current, env, now);
}
module.exports = { state, change, same };
